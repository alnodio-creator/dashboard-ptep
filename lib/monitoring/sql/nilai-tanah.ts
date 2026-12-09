import "server-only";

import { connection } from "next/server";

import { prismaZonaNilaiTanah } from "@/lib/prisma";
import { cachedQuery, MONITORING_TAGS } from "@/lib/monitoring/cache";
import type { KantorOption, NilaiTanahSkItem } from "@/lib/monitoring/types";

/**
 * Daftar Kantor Pertanahan yang punya peta ZNT ber-Nomor SK.
 * Query ±3 detik dan jarang berubah → cache 24 jam.
 */
async function queryKantorNilaiTanah(): Promise<KantorOption[]> {
  return prismaZonaNilaiTanah.$queryRaw<KantorOption[]>`
    SELECT w.kantorid, w.nama
    FROM wilayah.kantor w
    WHERE EXISTS (
      SELECT 1 FROM peta.zonanilaitanah z
      WHERE z.kantorid = w.kantorid AND z.nomorsk IS NOT NULL
    )
    ORDER BY w.nama
  `;
}

const cachedKantorNilaiTanah = cachedQuery(
  MONITORING_TAGS.nilaiTanah,
  queryKantorNilaiTanah,
  { revalidate: 60 * 60 * 24, key: "kantor" },
);

type SkRow = {
  kantorid: string;
  nama: string | null;
  tahundibuat: unknown;
  nomorsk: string;
  validsampai: Date | null;
  jumlah_zona: bigint;
  total_nilai_tanah: unknown;
};

/** Total nilai tanah (Σ mean × luasbatas) per Nomor SK untuk satu kantor. */
async function queryNilaiTanahPerSk(
  kantorid: string,
): Promise<NilaiTanahSkItem[]> {
  const rows = await prismaZonaNilaiTanah.$queryRaw<SkRow[]>`
    SELECT
      z.kantorid,
      w.nama,
      z.tahundibuat,
      z.nomorsk,
      z.validsampai,
      COUNT(*) AS jumlah_zona,
      ROUND(SUM(z.mean * z.luasbatas), 0) AS total_nilai_tanah
    FROM peta.zonanilaitanah z
    LEFT JOIN wilayah.kantor w ON w.kantorid = z.kantorid
    WHERE z.kantorid = ${kantorid}
      AND z.nomorsk IS NOT NULL
    GROUP BY z.kantorid, w.nama, z.nomorsk, z.validsampai, z.tahundibuat
    ORDER BY z.validsampai ASC NULLS LAST
  `;

  // Ubah BigInt/Decimal/Date jadi tipe polos supaya bisa di-cache & dikirim
  // sebagai props, dan hanya kolom yang dipakai UI.
  return rows.map((r) => ({
    kantorid: r.kantorid,
    nama: r.nama,
    tahundibuat: r.tahundibuat == null ? null : Number(r.tahundibuat),
    nomorsk: r.nomorsk,
    validsampai: r.validsampai ? r.validsampai.toISOString() : null,
    jumlah_zona: Number(r.jumlah_zona),
    total_nilai_tanah: Number(r.total_nilai_tanah ?? 0),
  }));
}

const cachedNilaiTanahPerSk = cachedQuery(
  MONITORING_TAGS.nilaiTanah,
  queryNilaiTanahPerSk,
  { revalidate: 60 * 30, key: "per-sk" },
);

export async function getKantorNilaiTanah(): Promise<KantorOption[]> {
  await connection();
  return cachedKantorNilaiTanah();
}

export async function getNilaiTanahPerSk(
  kantorid: string,
): Promise<NilaiTanahSkItem[]> {
  await connection();
  return cachedNilaiTanahPerSk(kantorid);
}
