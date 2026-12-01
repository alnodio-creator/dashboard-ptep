import "server-only";

import { connection } from "next/server";

import { prismaPenilaianTanah } from "@/lib/prisma";
import { cachedQuery, MONITORING_TAGS } from "@/lib/monitoring/cache";
import { toPlain } from "@/lib/monitoring/serialize";
import type { KontrakIlaspp } from "@/lib/monitoring/types";

/**
 * Realisasi kegiatan ILASPP (PHLN) tahun berjalan, diagregasi per kontrak.
 * Dipakai oleh halaman /Monitoring/detail-persentase-perusahaan.
 *
 * Tahap 5 (tahapan_kegiatan_id 4, 11, 18, 26) memakai dua sumber data zona:
 *  - "Data Final Zona"    : peta_znt                -> std_sesuai / jumlah_zona
 *  - "Data Progress Zona" : statistik_progress_zona -> (zona_progress_std_sesuai
 *                           + zona_progress_std_khusus) / jumlah_zona_progress
 */
async function queryRealisasiKontrakIlaspp(): Promise<KontrakIlaspp[]> {
  const data = await prismaPenilaianTanah.$queryRaw<unknown[]>`
      WITH stage_config AS (
          SELECT
              tk.kode AS kode_kegiatan,
              tk.tahapan_kegiatan_id,
              tk.nama_tahapan,
              tk.bobot,
              tk.ord
          FROM tatausaha.tahapan_kegiatan tk
      ),

      -- ============================================
      -- 1. DAFTAR BERKAS
      -- ============================================
      berkas_list AS (
          SELECT DISTINCT
              b.berkas_id,
              b.no_berkas,
              k.kode_kegiatan,
              k.tgl_mulai   AS tgl_mulai_kontrak,
              k.tgl_selesai AS tgl_selesai_kontrak,
              k.skala,
              k.anggaran,
              kk.nomor_kontrak,
              kk.nama_perusahaan,
              zmwk.namakantor,
              kl.nama AS kabupaten,
              zmwk.kantorid AS kanwilid
          FROM tatausaha.berkas b
          INNER JOIN tatausaha.kegiatan k            ON b.kontrak_id = k.kegiatan_id
          INNER JOIN tatausaha.kegiatan_lokasi kl    ON k.kegiatan_id = kl.kegiatan_id
          INNER JOIN tatausaha.kegiatan_kontrak kk   ON k.kegiatan_id = kk.kegiatan_id
          INNER JOIN dashboard.znt_master_kantor zmk ON zmk.kode = kl.wilayah_id
          INNER JOIN dashboard.znt_master_wilayah_kantor zmwk ON zmwk.kantorid = zmk.induk
          WHERE k.tgl_mulai >= DATE_TRUNC('year', CURRENT_DATE)
            AND k.tgl_mulai <  DATE_TRUNC('year', CURRENT_DATE) + INTERVAL '1 year'
            AND b.no_berkas <> '01/2026/0071'
            AND b.deleted_at IS NULL
            AND k.nama_anggaran = 'PHLN'
      ),

      -- ============================================
      -- 2. CHECKLIST TERBARU
      -- ============================================
      latest_checklist AS (
          SELECT DISTINCT ON (fc.berkas_id, fc.master_checklist_id)
              fc.berkas_id,
              fc.master_checklist_id,
              fc.status_kesesuaian,
              fc.catatan,
              fc.created_at
          FROM tatausaha.form_checklist fc
          ORDER BY fc.berkas_id, fc.master_checklist_id,
                   fc.created_at DESC, fc.form_checklist_id DESC
      ),

      -- ============================================
      -- 3. HISTORY TIMELINE
      -- ============================================
      history_timeline AS (
          SELECT DISTINCT ON (vhtd.berkas_id, vhtd.nama_tahapan)
              vhtd.berkas_id,
              vhtd.nama_tahapan,
              vhtd.masuk_tahapan_at,
              vhtd.keluar_tahapan_at,
              vhtd.tahapan_kegiatan_id
          FROM tatausaha.v_history_timeline_durasi vhtd
          INNER JOIN (SELECT DISTINCT berkas_id FROM berkas_list) bl
              ON bl.berkas_id = vhtd.berkas_id
          ORDER BY vhtd.berkas_id, vhtd.nama_tahapan,
                   vhtd.tahapan_kegiatan_id ASC,
                   vhtd.masuk_tahapan_at ASC,
                   vhtd.keluar_tahapan_at DESC
      ),

      -- ============================================
      -- 4. TIMELINE + JADWAL PER TAHAPAN
      -- ============================================
      timeline_detail AS (
          SELECT
              kt.berkas_id,
              kt.tahapan_kegiatan_id,
              ht.masuk_tahapan_at,
              ht.keluar_tahapan_at,
              kt.tgl_mulai   AS tgl_mulai_timeline,
              kt.tgl_selesai AS tgl_selesai_timeline,
              CASE
                  WHEN ht.masuk_tahapan_at IS NULL THEN 'Berkas Belum Dimulai'
                  WHEN kt.tgl_mulai IS NULL        THEN 'JADWAL BELUM TERSEDIA'
                  WHEN ht.masuk_tahapan_at::DATE <= kt.tgl_mulai::DATE THEN 'TEPAT WAKTU'
                  ELSE 'TERLAMBAT'
              END AS status_mulai,
              CASE
                  WHEN ht.masuk_tahapan_at IS NOT NULL
                   AND ht.keluar_tahapan_at IS NULL
                   AND CURRENT_DATE < kt.tgl_selesai::DATE
                      THEN 'ON PROGRESS'
                  WHEN ht.keluar_tahapan_at IS NOT NULL
                   AND ht.keluar_tahapan_at::DATE <= kt.tgl_selesai::DATE
                      THEN 'TEPAT WAKTU'
                  WHEN ht.keluar_tahapan_at IS NOT NULL
                   AND ht.keluar_tahapan_at::DATE > kt.tgl_selesai::DATE
                      THEN 'TERLAMBAT'
                  ELSE 'Berkas Belum Dimulai'
              END AS status_selesai
          FROM tatausaha.kegiatan_timeline kt
          LEFT JOIN history_timeline ht
              ON ht.tahapan_kegiatan_id = kt.tahapan_kegiatan_id
             AND ht.berkas_id = kt.berkas_id
      ),

      -- ============================================
      -- 5. SUMBER 1: STD FINAL dari peta_znt (INTEGER, bukan TEXT)
      -- ============================================
      std_perberkas AS (
          SELECT
              bl.berkas_id,
              COUNT(pz.smpbkrel)::INT                                    AS jumlah_zona,
              COUNT(pz.smpbkrel) FILTER (WHERE pz.smpbkrel <> 0)::INT    AS zona_std_sesuai,
              COUNT(pz.smpbkrel) FILTER (WHERE pz.smpbkrel = 0)::INT     AS zona_std_tdk_sesuai
          FROM (SELECT DISTINCT berkas_id FROM berkas_list) bl
          LEFT JOIN tatausaha.peta_znt pz ON pz.berkas_id = bl.berkas_id
          GROUP BY bl.berkas_id
      ),

      -- ============================================
      -- 6. SUMBER 2: PROGRESS REALTIME dari statistik_progress_zona
      -- ============================================
      progress_std_perberkas AS (
          SELECT
              b.berkas_id,
              COALESCE(spz.total_zona, 0)::INT AS jumlah_zona_progress,

              -- zona sampel >= 3 DAN std memenuhi syarat skala
              LEAST(
                  COALESCE(spz.zona_sampel_3_plus, 0),
                  CASE
                      WHEN b.skala_num = 2500
                          THEN COALESCE(spz.zona_std_0_20, 0)
                      WHEN b.skala_num IN (5000, 10000)
                          THEN COALESCE(spz.zona_std_0_20, 0)
                             + COALESCE(spz.zona_std_20_25, 0)
                      WHEN b.skala_num = 25000
                          THEN COALESCE(spz.zona_std_0_20, 0)
                             + COALESCE(spz.zona_std_20_25, 0)
                             + COALESCE(spz.zona_std_25_30, 0)
                      ELSE 0
                  END
              )::INT AS zona_progress_std_sesuai,

              -- [SESUAIKAN] kolom "zona std khusus" tidak ada di tabel,
              -- sementara diasumsikan = zona_std_invalid
              COALESCE(spz.zona_std_invalid, 0)::INT AS zona_progress_std_khusus

          FROM (
              -- '1:2500' / '1 : 2.500' / 2500  ->  2500
              SELECT DISTINCT
                  berkas_id,
                  NULLIF(
                      REGEXP_REPLACE(REGEXP_REPLACE(skala::TEXT, '^.*:', ''), '[^0-9]', '', 'g'),
                      ''
                  )::INT AS skala_num
              FROM berkas_list
          ) b
          INNER JOIN (
              -- ambil baris statistik terbaru per berkas
              SELECT DISTINCT ON (berkas_id) *
              FROM tatausaha.statistik_progress_zona
              ORDER BY berkas_id, updated_at DESC NULLS LAST, id DESC
          ) spz ON spz.berkas_id = b.berkas_id
      ),

      -- ============================================
      -- 7. STATISTIK CHECKLIST DAN TITIK SAMPEL
      -- ============================================
      stage_stats AS (
          SELECT
              bl.berkas_id,
              bl.no_berkas,
              bl.kode_kegiatan,
              bl.skala,
              bl.anggaran,
              bl.nomor_kontrak,
              bl.nama_perusahaan,
              bl.namakantor,
              bl.kabupaten,
              bl.kanwilid,
              vcp.target_titik,
              vcp.total_approved,

              COALESCE(sp.jumlah_zona, 0)          AS jumlah_zona,
              COALESCE(sp.zona_std_sesuai, 0)      AS zona_std_sesuai,
              COALESCE(sp.zona_std_tdk_sesuai, 0)  AS zona_std_tdk_sesuai,

              COALESCE(psp.jumlah_zona_progress, 0)     AS jumlah_zona_progress,
              COALESCE(psp.zona_progress_std_sesuai, 0) AS zona_progress_std_sesuai,
              COALESCE(psp.zona_progress_std_khusus, 0) AS zona_progress_std_khusus,

              sc.tahapan_kegiatan_id,
              sc.nama_tahapan,
              sc.bobot,
              sc.ord,

              COUNT(mc.master_checklist_id)::INT AS total_checklist,
              COUNT(mc.master_checklist_id) FILTER (
                  WHERE UPPER(TRIM(lc.status_kesesuaian)) = 'SESUAI'
              )::INT AS sesuai,
              COUNT(mc.master_checklist_id) FILTER (
                  WHERE UPPER(TRIM(lc.status_kesesuaian)) = 'TIDAK_SESUAI'
              )::INT AS tidak_sesuai,
              COUNT(mc.master_checklist_id) FILTER (
                  WHERE lc.master_checklist_id IS NULL
              )::INT AS belum_diperiksa
          FROM berkas_list bl
          INNER JOIN stage_config sc
              ON sc.kode_kegiatan = bl.kode_kegiatan
          LEFT JOIN tatausaha.master_checklist mc
              ON mc.tahapan_kegiatan_id = sc.tahapan_kegiatan_id
             AND mc.is_required = TRUE
             AND mc.is_aktif = TRUE
          LEFT JOIN latest_checklist lc
              ON lc.berkas_id = bl.berkas_id
             AND lc.master_checklist_id = mc.master_checklist_id
          LEFT JOIN tatausaha.v_combined_progress vcp
              ON bl.no_berkas = vcp.no_berkas
          LEFT JOIN std_perberkas sp
              ON bl.berkas_id = sp.berkas_id
          LEFT JOIN progress_std_perberkas psp
              ON bl.berkas_id = psp.berkas_id
          GROUP BY
              bl.berkas_id, bl.no_berkas, bl.kode_kegiatan, bl.skala, bl.anggaran,
              bl.nomor_kontrak, bl.nama_perusahaan, bl.namakantor, bl.kabupaten, bl.kanwilid,
              vcp.target_titik, vcp.total_approved,
              sp.jumlah_zona, sp.zona_std_sesuai, sp.zona_std_tdk_sesuai,
              psp.jumlah_zona_progress, psp.zona_progress_std_sesuai, psp.zona_progress_std_khusus,
              sc.tahapan_kegiatan_id, sc.nama_tahapan, sc.bobot, sc.ord
      ),

      -- ============================================
      -- 8a. RASIO ZONA TAHAP 5 (pilih sumber data)
      -- ============================================
      stage_zona AS (
          SELECT
              ss.*,
              CASE
                  WHEN ss.jumlah_zona > 0          THEN 'Data Final Zona'
                  WHEN ss.jumlah_zona_progress > 0 THEN 'Data Progress Zona'
                  ELSE 'Data Zona Belum Tersedia'
              END AS sumber_data_zona,

              CASE
                  -- Sumber 1: peta_znt
                  WHEN ss.jumlah_zona > 0 THEN
                      ss.zona_std_sesuai::NUMERIC / ss.jumlah_zona
                  -- Sumber 2: statistik_progress_zona
                  WHEN ss.jumlah_zona_progress > 0 THEN
                      LEAST(
                          (ss.zona_progress_std_sesuai + ss.zona_progress_std_khusus)::NUMERIC
                          / ss.jumlah_zona_progress,
                          1.0
                      )
                  ELSE 0
              END AS rasio_zona,

              CASE
                  WHEN ss.jumlah_zona > 0 THEN
                      ss.zona_std_sesuai < ss.jumlah_zona
                  WHEN ss.jumlah_zona_progress > 0 THEN
                      (ss.zona_progress_std_sesuai + ss.zona_progress_std_khusus) < ss.jumlah_zona_progress
                  ELSE TRUE
              END AS zona_belum_terpenuhi
          FROM stage_stats ss
      ),

      -- ============================================
      -- 8b. REALISASI SETIAP TAHAPAN
      -- ============================================
      stage_progress AS (
          SELECT
              sz.*,
              CASE
                  -- TAHAP 5: 50% checklist + 50% zona (sumber otomatis)
                  WHEN tahapan_kegiatan_id IN (4, 11, 18, 26)
                   AND total_checklist > 0
                   AND COALESCE(target_titik, 0) > 0
                      THEN ROUND(
                          (
                              (sesuai::NUMERIC / NULLIF(total_checklist, 0) * 0.5)
                            + (rasio_zona * 0.5)
                          ) * 100,
                          2
                      )

                  -- TAHAP 4
                  WHEN tahapan_kegiatan_id IN (3, 10, 17, 25)
                   AND total_checklist > 0
                   AND COALESCE(target_titik, 0) > 0
                      THEN ROUND(
                          (
                              (sesuai::NUMERIC / NULLIF(total_checklist, 0) * 0.05)
                            + (LEAST(COALESCE(total_approved, 0)::NUMERIC
                                     / NULLIF(target_titik, 0)::NUMERIC, 1.0) * 0.95)
                          ) * 100,
                          2
                      )

                  WHEN total_checklist > 0
                      THEN ROUND(sesuai::NUMERIC / NULLIF(total_checklist, 0) * 100, 2)

                  ELSE 0
              END AS realisasi
          FROM stage_zona sz
      ),

      -- ============================================
      -- 9. GABUNGKAN REALISASI + TIMELINE
      -- ============================================
      stage_with_timeline AS (
          SELECT
              sp.*,
              td.masuk_tahapan_at,
              td.keluar_tahapan_at,
              td.tgl_mulai_timeline,
              td.tgl_selesai_timeline,
              td.status_mulai,
              CASE
                  -- TAHAP 4
                  WHEN sp.tahapan_kegiatan_id IN (3, 10, 17, 25) THEN
                      CASE
                          WHEN td.tgl_selesai_timeline IS NULL THEN 'JADWAL BELUM TERSEDIA'
                          WHEN COALESCE(sp.target_titik, 0) = 0 THEN 'TARGET BELUM TERSEDIA'
                          WHEN COALESCE(sp.total_approved, 0) < sp.target_titik
                           AND CURRENT_DATE <= td.tgl_selesai_timeline::DATE THEN 'ON PROGRESS'
                          WHEN COALESCE(sp.total_approved, 0) < sp.target_titik
                           AND CURRENT_DATE >  td.tgl_selesai_timeline::DATE THEN 'TERLAMBAT'
                          ELSE 'TEPAT WAKTU'
                      END

                  -- TAHAP 5 (ikut sumber data zona yang dipakai)
                  WHEN sp.tahapan_kegiatan_id IN (4, 11, 18, 26) THEN
                      CASE
                          WHEN td.tgl_selesai_timeline IS NULL THEN 'JADWAL BELUM TERSEDIA'
                          WHEN td.masuk_tahapan_at IS NULL     THEN 'Berkas Belum Dimulai'
                          WHEN sp.zona_belum_terpenuhi
                           AND CURRENT_DATE <= td.tgl_selesai_timeline::DATE THEN 'ON PROGRESS'
                          WHEN sp.zona_belum_terpenuhi
                           AND CURRENT_DATE >  td.tgl_selesai_timeline::DATE THEN 'TERLAMBAT'
                          ELSE 'TEPAT WAKTU'
                      END

                  ELSE td.status_selesai
              END AS status_selesai
          FROM stage_progress sp
          LEFT JOIN timeline_detail td
              ON td.berkas_id = sp.berkas_id
             AND td.tahapan_kegiatan_id = sp.tahapan_kegiatan_id
      ),

      -- ============================================
      -- 10. REALISASI FISIK PER BERKAS
      -- ============================================
      final_progress AS (
          SELECT
              berkas_id, no_berkas, kode_kegiatan, skala, anggaran,
              nomor_kontrak, nama_perusahaan, namakantor, kabupaten, kanwilid,

              ROUND(SUM(CASE WHEN ord <= 7 THEN realisasi * bobot / 100 ELSE 0 END), 2)
                  AS realisasi_fisik,

              BOOL_AND(CASE WHEN ord <= 7 THEN realisasi = 100 ELSE TRUE END)
                  AS seluruh_tahapan_selesai,

              JSONB_AGG(
                  JSONB_BUILD_OBJECT(
                      'tahapan_kegiatan_id',      tahapan_kegiatan_id,
                      'nama_tahapan',             nama_tahapan,
                      'urutan',                   ord,
                      'bobot',                    bobot,
                      'total_checklist',          total_checklist,
                      'sesuai',                   sesuai,
                      'tidak_sesuai',             tidak_sesuai,
                      'belum_diperiksa',          belum_diperiksa,
                      'target_titik',             target_titik,
                      'total_approved',           total_approved,
                      'sumber_data_zona',         sumber_data_zona,
                      'jumlah_zona',              jumlah_zona,
                      'std_sesuai',               zona_std_sesuai,
                      'jumlah_zona_progress',     jumlah_zona_progress,
                      'zona_progress_std_sesuai', zona_progress_std_sesuai,
                      'zona_progress_std_khusus', zona_progress_std_khusus,
                      'realisasi', CASE WHEN ord = 8 AND total_checklist = 0 THEN NULL ELSE realisasi END,
                      'masuk_tahapan_at',         masuk_tahapan_at,
                      'keluar_tahapan_at',        keluar_tahapan_at,
                      'tgl_mulai_timeline',       tgl_mulai_timeline,
                      'tgl_selesai_timeline',     tgl_selesai_timeline,
                      'status_mulai',             status_mulai,
                      'status_selesai',           status_selesai
                  )
                  ORDER BY ord
              ) AS tahapan
          FROM stage_with_timeline
          GROUP BY
              berkas_id, no_berkas, kode_kegiatan, skala, anggaran,
              nomor_kontrak, nama_perusahaan, namakantor, kabupaten, kanwilid
      ),

      -- ============================================
      -- 11. AGREGASI PERUSAHAAN / KONTRAK
      -- ============================================
      company_progress AS (
          SELECT
              nomor_kontrak,
              MAX(nama_perusahaan) AS nama_perusahaan,
              MAX(kanwilid)        AS kanwilid,
              MAX(anggaran)        AS anggaran,
              COUNT(*)             AS total_berkas,
              ROUND(AVG(realisasi_fisik), 2) AS realisasi_fisik,
              BOOL_AND(seluruh_tahapan_selesai) AS seluruh_berkas_selesai,
              JSONB_AGG(
                  JSONB_BUILD_OBJECT(
                      'berkas_id',               berkas_id,
                      'no_berkas',               no_berkas,
                      'kode_kegiatan',           kode_kegiatan,
                      'skala',                   skala,
                      'kabupaten',               kabupaten,
                      'realisasi_fisik',         realisasi_fisik,
                      'seluruh_tahapan_selesai', seluruh_tahapan_selesai,
                      'tahapan',                 tahapan
                  )
                  ORDER BY kabupaten, no_berkas
              ) AS detail
          FROM final_progress
          GROUP BY nomor_kontrak
      )

      -- ============================================
      -- 12. HASIL AKHIR
      -- ============================================
      SELECT
          nama_perusahaan,
          nomor_kontrak AS no_kontrak,
          anggaran,
          kanwilid,
          total_berkas,
          realisasi_fisik,
          seluruh_berkas_selesai,
          detail
      FROM company_progress
      ORDER BY nama_perusahaan ASC;
    `;

  return toPlain<KontrakIlaspp[]>(data);
}

const cachedRealisasiKontrakIlaspp = cachedQuery(
  MONITORING_TAGS.realisasiKontrak,
  queryRealisasiKontrakIlaspp,
);

export async function getRealisasiKontrakIlaspp(): Promise<KontrakIlaspp[]> {
  // Render per-request (bukan saat build); data tetap dari cache.
  await connection();
  return cachedRealisasiKontrakIlaspp();
}
