import "server-only";

import { connection } from "next/server";

import { prismaPenilaianTanah } from "@/lib/prisma";
import { cachedQuery, MONITORING_TAGS } from "@/lib/monitoring/cache";
import { toPlain } from "@/lib/monitoring/serialize";
import type { ProgressIlasppItem } from "@/lib/monitoring/types";

type Row = Record<string, unknown>;

/**
 * Progress survey titik sampel ILASPP per berkas.
 * Dipakai oleh halaman /Monitoring/Progres-ilaspp.
 */
async function queryProgressIlaspp(): Promise<ProgressIlasppItem[]> {
  const rows = toPlain<Row[]>(
    await prismaPenilaianTanah.$queryRaw<Row[]>`
      SELECT
        b.no_berkas,
        k.kode_kegiatan,
        k.tgl_mulai,
        k.tgl_selesai,
        k.nama_kegiatan,
        kl.nama AS "Kabupaten",
        vcp.*
      FROM tatausaha.berkas b

      LEFT JOIN tatausaha.kegiatan k
        ON b.kontrak_id = k.kegiatan_id

      LEFT JOIN tatausaha.kegiatan_lokasi kl
        ON k.kegiatan_id = kl.kegiatan_id

      LEFT JOIN dashboard.znt_master_kantor zmk
        ON zmk.kode = kl.kantor_id

      LEFT JOIN dashboard.znt_master_wilayah_kantor zmwk
        ON zmwk.kantorid = zmk.induk

      LEFT JOIN tatausaha.v_combined_progress vcp
        ON b.no_berkas = vcp.no_berkas

      WHERE
        k.tgl_mulai > '2026-09-06'
        AND k.tgl_mulai < '2026-09-10'
        AND b.no_berkas <> '01/2026/0071'

      ORDER BY k.tgl_mulai DESC
    `,
  );

  // `vcp.*` mengembalikan seluruh kolom view. Ambil hanya kolom yang
  // dipakai UI supaya data yang dikirim ke browser seminimal mungkin.
  return rows.map((row) => ({
    no_berkas: row.no_berkas as string | null,
    kode_kegiatan: row.kode_kegiatan as string | null,
    tgl_mulai: row.tgl_mulai as string | null,
    tgl_selesai: row.tgl_selesai as string | null,
    nama_kegiatan: row.nama_kegiatan as string | null,
    Kabupaten: row.Kabupaten as string | null,
    berkas_id: (row.berkas_id ?? null) as string | null,
    nomor_kontrak: (row.nomor_kontrak ?? null) as string | null,
    nama_tahapan: (row.nama_tahapan ?? null) as string | null,
    nama_perusahaan: (row.nama_perusahaan ?? null) as string | null,
    penanggung_jawab: (row.penanggung_jawab ?? null) as string | null,
    anggaran: (row.anggaran ?? null) as string | number | null,
    target_titik: (row.target_titik ?? null) as number | null,
    target_luasan: (row.target_luasan ?? null) as number | null,
    jumlah_zona: (row.jumlah_zona ?? null) as number | null,
    total_pertanian: (row.total_pertanian ?? null) as string | number | null,
    total_non_pertanian: (row.total_non_pertanian ?? null) as
      string | number | null,
    total_titik: (row.total_titik ?? null) as string | number | null,
    total_approved: (row.total_approved ?? null) as string | number | null,
    total_rejected: (row.total_rejected ?? null) as string | number | null,
    total_not_approved: (row.total_not_approved ?? null) as
      string | number | null,
    total_surveyor: (row.total_surveyor ?? null) as string | number | null,
  }));
}

const cachedProgressIlaspp = cachedQuery(
  MONITORING_TAGS.progressIlaspp,
  queryProgressIlaspp,
);

export async function getProgressIlaspp(): Promise<ProgressIlasppItem[]> {
  // Render per-request (bukan saat build); data tetap dari cache.
  await connection();
  return cachedProgressIlaspp();
}
