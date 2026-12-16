import "server-only";

import { connection } from "next/server";

import { prismaPenilaianTanah } from "@/lib/prisma";
import { cachedQuery, MONITORING_TAGS } from "@/lib/monitoring/cache";
import { toPlain } from "@/lib/monitoring/serialize";
import type { JenisKegiatan, KanwilKegiatan } from "@/lib/monitoring/types";

const KODE_KEGIATAN: Record<JenisKegiatan, string> = {
  Pembuatan: "01",
  Pembaruan: "02",
};

/**
 * Realisasi kegiatan ZNT tahun berjalan, diagregasi per Kanwil.
 * Dipakai oleh halaman /Monitoring/detail-pembaruan.
 *
 * Kode kegiatan: "01" = Pembuatan, "02" = Pembaruan (parameter `jenis`).
 *
 * Dua jenis realisasi:
 *  - realisasi_qc    : checklist; tahap 4 = 5:95 checklist:titik,
 *                      tahap 5 = 50:50 checklist:zona
 *  - realisasi_fisik : Σ (persen file terunggah tahapan × bobot)
 *                      tahap 4 = 5% file + 95% titik approved / target
 *                      tahap 5 = 5% file + 95% zona_std_sesuai / jumlah_zona
 */
async function queryRealisasiKegiatan(
  jenis: JenisKegiatan,
): Promise<KanwilKegiatan[]> {
  const kodeKegiatan = KODE_KEGIATAN[jenis];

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
              k.nama_anggaran,
              kk.jenis_kontrak,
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
            AND b.deleted_at IS NULL
            AND k.kode_kegiatan = ${kodeKegiatan}
      ),

      -- ============================================
      -- 1a. MASTER FILE WAJIB PER TAHAPAN
      --     tahapan_id = tahapan_kegiatan_id
      --     opsional = TRUE -> hanya dihitung bila sudah diunggah
      --                (pihak ketiga / required tidak diset)
      -- ============================================
      master_file (id, tahapan_id, param, label, by_role, opsional) AS (
          VALUES
          -- ---------- PEMBUATAN ZNT (kode 01) ----------
          (11,  1,  'pembuatan_znt_peta_rencana_area_kerja',              'Peta Rencana Area Kerja',                                             'gis-op',      FALSE),
          (12,  1,  'pembuatan_znt_sk_penyelenggaraan_pembuatan_znt',     'SK Penyelenggaraan Penilaian Tanah Pembuatan Peta ZNT',               'team-leader', FALSE),
          (13,  1,  'pembuatan_znt_surat_tugas',                          'Surat Tugas',                                                         'team-leader', FALSE),
          (14,  1,  'pembuatan_znt_rencana_jadwal_kegiatan',              'Rencana Jadwal Kegiatan',                                             'team-leader', FALSE),
          (15,  1,  'pembuatan_znt_ba_hasil_koordinasi',                  'Berita Acara Hasil Koordinasi',                                       'team-leader', FALSE),
          (16,  1,  'pembuatan_znt_peta_area_kerja_disepakati',           'Peta Area Kerja yang Disepakati',                                     'gis-op',      FALSE),
          (17,  1,  'pembuatan_znt_daftar_perlengkapan_alat_kerja',       'Daftar Alat Kerja Lapangan',                                          'team-leader', FALSE),
          (18,  1,  'pembuatan_znt_laporan_pendahuluan',                  'Laporan Pendahuluan',                                                 'team-leader', TRUE),
          (21,  2,  'pembuatan_znt_peta_area_kerja_aoi',                  'Peta Area Kerja (AOI)',                                               'gis-op',      FALSE),
          (22,  2,  'pembuatan_znt_delineasi_zona_awal',                  'Delineasi Zona Awal Nilai Tanah',                                     'gis-op',      FALSE),
          (331, 33, 'pembuatan_znt_survei_batas_zona_awal',               'Survei Batas Zona Awal Nilai Tanah',                                  'gis-op',      FALSE),
          (31,  3,  'pembuatan_znt_peta_pembagian_lokasi_data_sampel',    'Peta Pembagian Lokasi Pengumpulan Data Sampel Nilai Tanah',           'team-leader', FALSE),
          (32,  3,  'pembuatan_znt_kk_pembagian_lokasi_pengumpulan_data', 'Kertas Kerja Pembagian Lokasi Pengumpulan Data Sampel Nilai Tanah',   'team-leader', FALSE),
          (41,  4,  'pembuatan_znt_peta_shp_sebaran_sampel',              'Titik Sampel',                                                        'gis-op',      FALSE),
          (42,  4,  'pembuatan_znt_peta_shp_standar_deviasi',             'Simpangan Baku Relatif',                                              'gis-op',      FALSE),
          (43,  4,  'pembuatan_znt_peta_shp_znt',                         'Zona Nilai Tanah',                                                    'gis-op',      FALSE),
          (50,  5,  'pembuatan_znt_peta_pdf_zona_awal_nilai_tanah',       'Peta Zona Awal Nilai Tanah',                                          'team-leader', FALSE),
          (51,  5,  'pembuatan_znt_peta_pdf_sebaran_sampel',              'Peta Sebaran Sampel Nilai Tanah',                                     'team-leader', FALSE),
          (52,  5,  'pembuatan_znt_peta_pdf_standar_deviasi',             'Peta Simpangan Baku Relatif',                                         'team-leader', FALSE),
          (53,  5,  'pembuatan_znt_peta_pdf_znt',                         'Peta Zona Nilai Tanah',                                               'team-leader', FALSE),
          (54,  5,  'pembuatan_znt_ba_upload_ke_sipenta',                 'Berita Acara Unggah Peta pada Aplikasi SIPENTA',                      'team-leader', TRUE),
          (61,  6,  'pembuatan_znt_laporan_akhir_pembuatan_znt',          'Laporan Akhir Pembuatan Peta Zona Nilai Tanah',                       'team-leader', FALSE),

          -- ---------- PEMBARUAN ZNT (kode 02) ----------
          (71,  7,  'pembaruan_znt_peta_rencana_area_kerja',              'Peta Rencana Area Kerja',                                             'gis-op',      FALSE),
          (72,  7,  'pembaruan_znt_sk_tim_penyelenggara_penilaian_tanah', 'SK Tim Penyelenggara Penilaian Tanah',                                'team-leader', FALSE),
          (73,  7,  'pembaruan_znt_surat_tugas',                          'Surat Tugas',                                                         'team-leader', FALSE),
          (74,  7,  'pembaruan_znt_rencana_jadwal_kegiatan',              'Rencana Jadwal Kegiatan',                                             'team-leader', FALSE),
          (75,  7,  'pembaruan_znt_berita_acara_hasil_koordinasi',        'Berita Acara Hasil Koordinasi',                                       'team-leader', FALSE),
          (76,  7,  'pembaruan_znt_peta_area_kerja_yang_disepakati',      'Peta Area Kerja yang Disepakati',                                     'gis-op',      FALSE),
          (77,  7,  'pembaruan_znt_dokumen_alat_kerja_lapangan',          'Dokumen Kelengkapan Alat Kerja',                                      'team-leader', FALSE),
          (81,  8,  'pembaruan_znt_delineasi_perubahan_batas_zona_baru',  'Delineasi Perubahan Batas Zona Baru',                                 'gis-op',      FALSE),
          (91,  9,  'pembaruan_znt_peta_pembagian_lokasi_survei_batas',   'Peta Pembagian Lokasi Survei Batas Zona yang akan diperbarui',        'team-leader', FALSE),
          (92,  9,  'pembaruan_znt_kertas_kerja_pembagian_lokasi_survei', 'Kertas Kerja Pembagian Lokasi Survei Batas Zona yang akan diperbarui', 'team-leader', FALSE),
          (93,  9,  'pembaruan_znt_peta_hasil_survei_batas_zona_shp',     'Peta Hasil Survei Batas Zona Nilai Tanah Yang Diperbarui',            'gis-op',      FALSE),  -- upload_step [9,10,11], dihitung di tahap 9
          (101, 10, 'pembaruan_znt_peta_pembagian_lokasi_data_sampel',    'Peta Pembagian Lokasi Pengumpulan Data Sampel Nilai Tanah',           'team-leader', FALSE),
          (102, 10, 'pembaruan_znt_kk_pembagian_lokasi_pengumpulan_data', 'Kertas Kerja Pembagian Lokasi Pengumpulan Data Sampel Nilai Tanah',   'team-leader', FALSE),
          (111, 11, 'pembaruan_znt_data_shp_titik_zona',                  'Titik Zona',                                                          'gis-op',      FALSE),
          (112, 11, 'pembaruan_znt_data_shp_titik_sampel',                'Titik Sampel',                                                        'gis-op',      FALSE),
          (113, 11, 'pembaruan_znt_data_shp_zona_nilai_tanah',            'Zona Nilai Tanah',                                                    'gis-op',      FALSE),  -- upload_step [10,11], dihitung di tahap 11
          (121, 12, 'pembaruan_znt_peta_hasil_survei_batas_zona_pdf',     'Peta Hasil Survei Batas Zona Nilai Tanah Yang Diperbarui',            'team-leader', FALSE),
          (122, 12, 'pembaruan_znt_peta_sebaran_sampel_nilai_tanah',      'Peta Sebaran Sampel Nilai Tanah',                                     'team-leader', FALSE),
          (123, 12, 'pembaruan_znt_peta_simpangan_baku_relatif',          'Peta Simpangan Baku Relatif',                                         'team-leader', TRUE),   -- tidak required
          (124, 12, 'pembaruan_znt_peta_zona_nilai_tanah',                'Peta Zona Nilai Tanah',                                               'team-leader', FALSE),
          (131, 13, 'pembaruan_znt_laporan_pembaruan_peta_znt',           'Laporan Pembaruan Peta Zona Nilai Tanah',                             'team-leader', FALSE)
      ),

      -- ============================================
      -- 1b. FILE TERAKHIR YANG DIUNGGAH PER BERKAS + PARAM
      -- ============================================
      history_file_terbaru AS (
          SELECT DISTINCT ON (hk.berkas_id, hf.param)
              hk.berkas_id,
              hf.param,
              hf.created_at AS tgl_upload
          FROM tatausaha.history_file hf
          INNER JOIN tatausaha.history_kegiatan hk
              ON hk.history_kegiatan_id = hf.history_kegiatan_id
          INNER JOIN (SELECT DISTINCT berkas_id FROM berkas_list) bl
              ON bl.berkas_id = hk.berkas_id
          WHERE hf.param IN (SELECT param FROM master_file)
          ORDER BY hk.berkas_id, hf.param, hf.created_at DESC
      ),

      -- ============================================
      -- 1c. REKAP UPLOAD FILE PER BERKAS + TAHAPAN
      --     (hanya tahapan milik kode kegiatan berkas tsb)
      -- ============================================
      upload_per_tahapan AS (
          SELECT
              bl.berkas_id,
              mf.tahapan_id AS tahapan_kegiatan_id,
              COUNT(*) FILTER (
                  WHERE NOT mf.opsional OR hft.param IS NOT NULL
              )::INT                  AS jumlah_file,
              COUNT(hft.param)::INT   AS jumlah_terupload
          FROM (SELECT DISTINCT berkas_id, kode_kegiatan FROM berkas_list) bl
          INNER JOIN stage_config sc
              ON sc.kode_kegiatan::TEXT = bl.kode_kegiatan::TEXT
          INNER JOIN master_file mf
              ON mf.tahapan_id = sc.tahapan_kegiatan_id
          LEFT JOIN history_file_terbaru hft
              ON hft.berkas_id = bl.berkas_id
             AND hft.param     = mf.param
          GROUP BY bl.berkas_id, mf.tahapan_id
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
      --    Untuk tahapan yang SEDANG berjalan, view mengisi
      --    keluar_tahapan_at = CURRENT_TIMESTAMP. Baris itu dianggap belum
      --    keluar (NULL), supaya statusnya ON PROGRESS dan tidak terbaca
      --    "selesai hari ini". CURRENT_TIMESTAMP tetap sama dalam satu query.
      -- ============================================
      history_timeline AS (
          SELECT
              vhtd.berkas_id,
              vhtd.tahapan_kegiatan_id,
              MAX(vhtd.nama_tahapan)     AS nama_tahapan,
              MIN(vhtd.masuk_tahapan_at) AS masuk_tahapan_at,
              CASE
                  WHEN BOOL_OR(vhtd.keluar_tahapan_at = CURRENT_TIMESTAMP) THEN NULL
                  ELSE MAX(vhtd.keluar_tahapan_at)
              END AS keluar_tahapan_at
          FROM tatausaha.v_history_timeline_durasi vhtd
          INNER JOIN (SELECT DISTINCT berkas_id FROM berkas_list) bl
              ON bl.berkas_id = vhtd.berkas_id
          GROUP BY vhtd.berkas_id, vhtd.tahapan_kegiatan_id
      ),

      -- ============================================
      -- 4. TIMELINE + JADWAL PER TAHAPAN
      --    Basis = setiap berkas × tahapan kegiatannya. Jadwal
      --    (kegiatan_timeline) dan history sama-sama di-LEFT JOIN, karena
      --    jadwal hanya tersedia untuk berkas PHLN; berkas APBN/APBD tetap
      --    mendapat masuk/keluar tahapan dan status.
      -- ============================================
      timeline_detail AS (
          SELECT
              bl.berkas_id,
              sc.tahapan_kegiatan_id,
              ht.masuk_tahapan_at,
              ht.keluar_tahapan_at,
              kt.tgl_mulai   AS tgl_mulai_timeline,
              kt.tgl_selesai AS tgl_selesai_timeline,
              CASE
                  WHEN ht.masuk_tahapan_at IS NULL THEN 'Berkas Belum Dimulai'
                  WHEN kt.tgl_mulai IS NULL        THEN 'Jadwal Belum Tersedia'
                  WHEN ht.masuk_tahapan_at::DATE <= kt.tgl_mulai::DATE THEN 'TEPAT WAKTU'
                  ELSE 'TERLAMBAT'
              END AS status_mulai,
              CASE
                  WHEN ht.masuk_tahapan_at IS NULL THEN 'Berkas Belum Dimulai'
                  -- masih di tahapan ini
                  WHEN ht.keluar_tahapan_at IS NULL
                   AND (kt.tgl_selesai IS NULL OR CURRENT_DATE <= kt.tgl_selesai::DATE)
                      THEN 'ON PROGRESS'
                  WHEN ht.keluar_tahapan_at IS NULL
                      THEN 'TERLAMBAT'
                  -- sudah keluar tahapan
                  WHEN kt.tgl_selesai IS NULL THEN 'Jadwal Belum Tersedia'
                  WHEN ht.keluar_tahapan_at::DATE <= kt.tgl_selesai::DATE THEN 'TEPAT WAKTU'
                  ELSE 'TERLAMBAT'
              END AS status_selesai
          FROM (SELECT DISTINCT berkas_id, kode_kegiatan FROM berkas_list) bl
          INNER JOIN stage_config sc
              ON sc.kode_kegiatan::TEXT = bl.kode_kegiatan::TEXT
          LEFT JOIN tatausaha.kegiatan_timeline kt
              ON kt.berkas_id = bl.berkas_id
             AND kt.tahapan_kegiatan_id = sc.tahapan_kegiatan_id
          LEFT JOIN history_timeline ht
              ON ht.berkas_id = bl.berkas_id
             AND ht.tahapan_kegiatan_id = sc.tahapan_kegiatan_id
      ),

      -- ============================================
      -- TAHAP 5: STD per berkas (logika realisasi-kegiatan, kolom TEXT)
      -- ============================================
      std_perberkas AS (
          SELECT
              bl.berkas_id,
              bl.no_berkas,
              COUNT(pz.smpbkrel)::INTEGER::TEXT                                  AS jumlah_zona,
              COUNT(pz.smpbkrel) FILTER (WHERE pz.nilaizn <> 0)::INTEGER::TEXT   AS zona_std_sesuai,
              COUNT(pz.smpbkrel) FILTER (WHERE pz.smpbkrel = 0)::INTEGER::TEXT   AS zona_std_tdk_sesuai,
              ROUND(
                  COUNT(pz.smpbkrel) FILTER (WHERE pz.smpbkrel <> 0)::NUMERIC
                  / NULLIF(COUNT(pz.smpbkrel), 0) * 100,
                  2
              ) AS persentase_std
          FROM berkas_list bl
          LEFT JOIN tatausaha.peta_znt pz ON bl.berkas_id = pz.berkas_id
          GROUP BY bl.berkas_id, bl.no_berkas
      ),

      -- ============================================
      -- TAHAP 5: PROGRESS REALTIME dari statistik_progress_zona
      --          (sama seperti realisasi-kontrak)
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
      -- 5. STATISTIK CHECKLIST DAN TITIK SAMPEL
      -- ============================================
      stage_stats AS (
          SELECT
              bl.berkas_id,
              bl.no_berkas,
              bl.kode_kegiatan,
              bl.skala,
              bl.anggaran,
              bl.nama_anggaran,
              bl.jenis_kontrak,
              bl.nomor_kontrak,
              bl.nama_perusahaan,
              bl.namakantor,
              bl.kabupaten,
              bl.kanwilid,
              vcp.target_titik,
              vcp.total_approved,
              sp.jumlah_zona,
              sp.zona_std_sesuai,
              sp.zona_std_tdk_sesuai,
              COALESCE(psp.jumlah_zona_progress, 0)     AS jumlah_zona_progress,
              COALESCE(psp.zona_progress_std_sesuai, 0) AS zona_progress_std_sesuai,
              COALESCE(psp.zona_progress_std_khusus, 0) AS zona_progress_std_khusus,
              CASE
                  WHEN COALESCE(sp.jumlah_zona, '0')::INT > 0       THEN 'Data Final Zona'
                  WHEN COALESCE(psp.jumlah_zona_progress, 0) > 0    THEN 'Data Progress Zona'
                  ELSE 'Data Zona Belum Tersedia'
              END AS sumber_data_zona,
              sc.tahapan_kegiatan_id,
              sc.nama_tahapan,
              sc.bobot,
              sc.ord,
              COUNT(mc.master_checklist_id)::INT AS total_checklist,
              COUNT(mc.master_checklist_id) FILTER (
                  WHERE UPPER(BTRIM(lc.status_kesesuaian::TEXT)) = 'SESUAI'
              )::INT AS sesuai,
              COUNT(mc.master_checklist_id) FILTER (
                  WHERE UPPER(BTRIM(lc.status_kesesuaian::TEXT)) = 'TIDAK_SESUAI'
              )::INT AS tidak_sesuai,
              COUNT(mc.master_checklist_id) FILTER (
                  WHERE lc.master_checklist_id IS NULL
              )::INT AS belum_diperiksa
          FROM berkas_list bl
          INNER JOIN stage_config sc
              ON sc.kode_kegiatan::TEXT = bl.kode_kegiatan::TEXT
          LEFT JOIN tatausaha.master_checklist mc
              ON mc.tahapan_kegiatan_id = sc.tahapan_kegiatan_id
             AND mc.is_required = TRUE
             AND mc.is_aktif = TRUE
             AND (
                   sc.tahapan_kegiatan_id <> 7
                OR (
                     sc.tahapan_kegiatan_id = 7
                     AND (
                           NULLIF(BTRIM(mc.jenis_kontrak::TEXT), '') IS NULL
                        OR (UPPER(BTRIM(bl.jenis_kontrak::TEXT)) = 'SWAKELOLA'
                            AND UPPER(BTRIM(mc.jenis_kontrak::TEXT)) = 'SWAKELOLA')
                        OR (UPPER(BTRIM(bl.jenis_kontrak::TEXT)) = 'PENYEDIA BARANG/JASA'
                            AND UPPER(BTRIM(mc.jenis_kontrak::TEXT)) = 'PIHAK_KETIGA')
                     )
                   )
             )
          LEFT JOIN latest_checklist lc
              ON lc.berkas_id = bl.berkas_id
             AND lc.master_checklist_id = mc.master_checklist_id
          LEFT JOIN tatausaha.v_combined_progress vcp
              ON bl.no_berkas::TEXT = vcp.no_berkas::TEXT
          LEFT JOIN std_perberkas sp
              ON bl.berkas_id = sp.berkas_id
          LEFT JOIN progress_std_perberkas psp
              ON bl.berkas_id = psp.berkas_id
          GROUP BY
              bl.berkas_id, bl.no_berkas, bl.kode_kegiatan, bl.skala, bl.anggaran,
              bl.nama_anggaran, bl.jenis_kontrak, bl.nomor_kontrak, bl.nama_perusahaan,
              bl.namakantor, bl.kabupaten, bl.kanwilid,
              vcp.target_titik, vcp.total_approved,
              sp.jumlah_zona, sp.zona_std_sesuai, sp.zona_std_tdk_sesuai,
              psp.jumlah_zona_progress, psp.zona_progress_std_sesuai, psp.zona_progress_std_khusus,
              sc.tahapan_kegiatan_id, sc.nama_tahapan, sc.bobot, sc.ord
      ),

      -- ============================================
      -- 6. REALISASI SETIAP TAHAPAN
      -- ============================================
      stage_progress AS (
          SELECT
              ss.*,

              -- ---------- REALISASI QC (logika lama realisasi-kegiatan) ----------
              CASE
                  -- TAHAP 5: 50% checklist + 50% zona
                  WHEN ss.tahapan_kegiatan_id IN (4, 11, 18, 26)
                   AND ss.total_checklist > 0
                   AND COALESCE(ss.target_titik, 0) > 0
                      THEN ROUND(
                          (
                              (ss.sesuai::NUMERIC / NULLIF(ss.total_checklist, 0) * 0.5)
                            + (NULLIF(ss.zona_std_sesuai, 'BELUM MENGOLAH STD ZONA')::NUMERIC
                               / NULLIF(NULLIF(ss.jumlah_zona, 'BELUM MENGOLAH STD ZONA')::NUMERIC, 0)
                               * 0.5)
                          ) * 100,
                          2
                      )
                  -- TAHAP 4: 5% checklist + 95% titik
                  WHEN ss.tahapan_kegiatan_id IN (3, 10, 17, 25)
                   AND ss.total_checklist > 0
                   AND COALESCE(ss.target_titik, 0) > 0
                      THEN ROUND(
                          (
                              (ss.sesuai::NUMERIC / NULLIF(ss.total_checklist, 0) * 0.05)
                            + (LEAST(COALESCE(ss.total_approved, 0)::NUMERIC
                                     / NULLIF(ss.target_titik, 0)::NUMERIC, 1.0) * 0.95)
                          ) * 100,
                          2
                      )
                  WHEN ss.total_checklist > 0
                      THEN ROUND(ss.sesuai::NUMERIC / NULLIF(ss.total_checklist, 0) * 100, 2)
                  ELSE 0
              END AS realisasi_qc,

              -- ---------- REALISASI FISIK (file terunggah / file wajib) ----------
              upt.jumlah_file,
              upt.jumlah_terupload,
              CASE
                  -- TAHAP 5: 5% file + 95% zona
                  WHEN ss.tahapan_kegiatan_id IN (4, 11, 18, 26)
                   AND ss.total_checklist > 0
                   AND COALESCE(ss.target_titik, 0) > 0
                      THEN ROUND(
                          (
                              (COALESCE(upt.jumlah_terupload::NUMERIC / NULLIF(upt.jumlah_file, 0), 0) * 0.05)
                            + (LEAST(
                                   COALESCE(
                                       NULLIF(ss.zona_std_sesuai, 'BELUM MENGOLAH STD ZONA')::NUMERIC
                                       / NULLIF(NULLIF(ss.jumlah_zona, 'BELUM MENGOLAH STD ZONA')::NUMERIC, 0),
                                       0
                                   ),
                                   1.0
                               ) * 0.95)
                          ) * 100,
                          2
                      )
                  -- TAHAP 4: 5% file + 95% titik
                  WHEN ss.tahapan_kegiatan_id IN (3, 10, 17, 25)
                   AND ss.total_checklist > 0
                   AND COALESCE(ss.target_titik, 0) > 0
                      THEN ROUND(
                          (
                              (COALESCE(upt.jumlah_terupload::NUMERIC / NULLIF(upt.jumlah_file, 0), 0) * 0.05)
                            + (LEAST(COALESCE(ss.total_approved, 0)::NUMERIC
                                     / NULLIF(ss.target_titik, 0)::NUMERIC, 1.0) * 0.95)
                          ) * 100,
                          2
                      )
                  WHEN ss.total_checklist > 0
                      THEN ROUND(upt.jumlah_terupload::NUMERIC / NULLIF(upt.jumlah_file, 0) * 100, 2)
                  ELSE 0
              END AS realisasi_fisik_tahapan
          FROM stage_stats ss
          LEFT JOIN upload_per_tahapan upt
              ON upt.berkas_id = ss.berkas_id
             AND upt.tahapan_kegiatan_id = ss.tahapan_kegiatan_id
      ),

      -- ============================================
      -- 7. GABUNGKAN REALISASI + TIMELINE (logika realisasi-kegiatan)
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
                  -- TAHAP 4: total_approved vs target_titik
                  WHEN sp.tahapan_kegiatan_id IN (3, 10, 17, 25) THEN
                      CASE
                          WHEN td.tgl_selesai_timeline IS NULL       THEN 'Jadwal Belum Tersedia'
                          WHEN COALESCE(sp.target_titik, 0) = 0      THEN 'TARGET BELUM TERSEDIA'
                          WHEN COALESCE(sp.total_approved, 0) < sp.target_titik
                           AND CURRENT_DATE <= td.tgl_selesai_timeline::DATE THEN 'ON PROGRESS'
                          WHEN COALESCE(sp.total_approved, 0) < sp.target_titik
                           AND CURRENT_DATE >  td.tgl_selesai_timeline::DATE THEN 'TERLAMBAT'
                          ELSE 'TEPAT WAKTU'
                      END
                  -- TAHAP 5: zona_std_sesuai vs jumlah_zona
                  WHEN sp.tahapan_kegiatan_id IN (4, 11, 18, 26) THEN
                      CASE
                          WHEN td.tgl_selesai_timeline IS NULL THEN 'Jadwal Belum Tersedia'
                          WHEN td.masuk_tahapan_at IS NULL     THEN 'Berkas Belum Dimulai'
                          WHEN COALESCE(sp.jumlah_zona, '0') !~ '^[0-9]+$'
                            OR COALESCE(sp.jumlah_zona, '0')::INT = 0 THEN 'ON PROGRESS'
                          WHEN COALESCE(sp.zona_std_sesuai, '0')::INT < sp.jumlah_zona::INT
                           AND CURRENT_DATE <= td.tgl_selesai_timeline::DATE THEN 'ON PROGRESS'
                          WHEN COALESCE(sp.zona_std_sesuai, '0')::INT < sp.jumlah_zona::INT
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
      -- 8. REALISASI PER BERKAS
      -- ============================================
      final_progress AS (
          SELECT
              berkas_id, no_berkas, kode_kegiatan, skala, anggaran, nama_anggaran,
              nomor_kontrak, nama_perusahaan, namakantor, kabupaten, kanwilid,

              -- Realisasi fisik berkas: Σ (persen upload tahapan × bobot)
              ROUND(SUM(CASE WHEN ord <= 7
                             THEN COALESCE(realisasi_fisik_tahapan, 0) * bobot / 100
                             ELSE 0 END), 2)
                  AS realisasi_fisik,

              BOOL_AND(CASE WHEN ord <= 7
                            THEN COALESCE(realisasi_fisik_tahapan, 0) = 100
                            ELSE TRUE END)
                  AS seluruh_tahapan_selesai_fisik,

              -- Realisasi QC berkas (nilai lama "realisasi_fisik" di realisasi-kegiatan)
              ROUND(SUM(CASE WHEN ord <= 7 THEN realisasi_qc * bobot / 100 ELSE 0 END), 2)
                  AS realisasi_qc,

              BOOL_AND(CASE WHEN ord <= 7 THEN realisasi_qc = 100 ELSE TRUE END)
                  AS seluruh_tahapan_selesai,

              JSONB_AGG(
                  JSONB_BUILD_OBJECT(
                      'tahapan_kegiatan_id',  tahapan_kegiatan_id,
                      'nama_tahapan',         nama_tahapan,
                      'urutan',               ord,
                      'bobot',                bobot,
                      'total_checklist',      total_checklist,
                      'sesuai',               sesuai,
                      'tidak_sesuai',         tidak_sesuai,
                      'belum_diperiksa',      belum_diperiksa,
                      'target_titik',         target_titik,
                      'total_approved',       total_approved,
                      'sumber_data_zona',         sumber_data_zona,
                      'jumlah_zona',              jumlah_zona,
                      'std_sesuai',               zona_std_sesuai,
                      'jumlah_zona_progress',     jumlah_zona_progress,
                      'zona_progress_std_sesuai', zona_progress_std_sesuai,
                      'zona_progress_std_khusus', zona_progress_std_khusus,
                      'realisasi',            CASE WHEN ord = 8 AND total_checklist = 0
                                                   THEN NULL ELSE realisasi_qc END,
                      'jumlah_file',          jumlah_file,
                      'jumlah_terupload',     jumlah_terupload,
                      'realisasi_fisik',      realisasi_fisik_tahapan,
                      'masuk_tahapan_at',     masuk_tahapan_at,
                      'keluar_tahapan_at',    keluar_tahapan_at,
                      'tgl_mulai_timeline',   tgl_mulai_timeline,
                      'tgl_selesai_timeline', tgl_selesai_timeline,
                      'status_mulai',         status_mulai,
                      'status_selesai',       status_selesai
                  )
                  ORDER BY ord
              ) AS tahapan
          FROM stage_with_timeline
          GROUP BY
              berkas_id, no_berkas, kode_kegiatan, skala, anggaran, nama_anggaran,
              nomor_kontrak, nama_perusahaan, namakantor, kabupaten, kanwilid
          ORDER BY
          		  kabupaten ASC,
                    realisasi_fisik DESC
          
      ),

      -- ============================================
      -- 9. AGREGASI PER KONTRAK & KANWIL
      -- ============================================
      contract_progress AS (
          SELECT
              kanwilid,
              kode_kegiatan,
              nomor_kontrak,
              MAX(nama_perusahaan::TEXT) AS nama_perusahaan,
              MAX(anggaran)              AS anggaran,
              MAX(nama_anggaran::TEXT)   AS nama_anggaran,
              COUNT(*)                   AS total_berkas
          FROM final_progress
          GROUP BY kanwilid, nomor_kontrak, kode_kegiatan
      ),

      kanwil_progress AS (
          SELECT
              fp.kanwilid,
              fp.kode_kegiatan,
              MAX(fp.namakantor::TEXT)                 AS nama_kanwil,
              COALESCE(kcs.total_anggaran, 0::NUMERIC) AS anggaran,
              COUNT(*)                                 AS total_berkas,
              ROUND(AVG(fp.realisasi_fisik), 2)           AS realisasi_fisik,
              BOOL_AND(fp.seluruh_tahapan_selesai_fisik)  AS seluruh_berkas_selesai_fisik,
              ROUND(AVG(fp.realisasi_qc), 2)              AS realisasi_qc,
              BOOL_AND(fp.seluruh_tahapan_selesai)        AS seluruh_berkas_selesai,
              kcs.kontrak,
              JSONB_AGG(
                  JSONB_BUILD_OBJECT(
                      'berkas_id',                     fp.berkas_id,
                      'no_berkas',                     fp.no_berkas,
                      'kode_kegiatan',                 fp.kode_kegiatan,
                      'anggaran',                      fp.anggaran,
                      'nama_anggaran',                 fp.nama_anggaran,
                      'skala',                         fp.skala,
                      'kabupaten',                     fp.kabupaten,
                      'no_kontrak',                    fp.nomor_kontrak,
                      'nama_perusahaan',               fp.nama_perusahaan,
                      'realisasi_fisik',               fp.realisasi_fisik,
                      'seluruh_tahapan_selesai_fisik', fp.seluruh_tahapan_selesai_fisik,
                      'realisasi_qc',                  fp.realisasi_qc,
                      'seluruh_tahapan_selesai',       fp.seluruh_tahapan_selesai,
                      -- Jadwal kegiatan: cadangan timeline bila berkas tidak
                      -- punya jadwal per tahapan (berkas APBN/APBD).
                      'tgl_mulai_kegiatan',            bk.tgl_mulai_kontrak,
                      'tgl_selesai_kegiatan',          bk.tgl_selesai_kontrak,
                      'tahapan',                       fp.tahapan
                  )
                  ORDER BY fp.realisasi_fisik DESC NULLS LAST, fp.kabupaten, fp.no_berkas
              ) AS detail
          FROM final_progress fp
          LEFT JOIN (
              SELECT DISTINCT ON (berkas_id)
                  berkas_id, tgl_mulai_kontrak, tgl_selesai_kontrak
              FROM berkas_list
              ORDER BY berkas_id
          ) bk
              ON bk.berkas_id = fp.berkas_id
          LEFT JOIN (
              SELECT
                  kanwilid,
                  kode_kegiatan,
                  SUM(anggaran) AS total_anggaran,
                  JSONB_AGG(
                      JSONB_BUILD_OBJECT(
                          'no_kontrak',      nomor_kontrak,
                          'nama_perusahaan', nama_perusahaan,
                          'anggaran',        anggaran,
                          'nama_anggaran',   nama_anggaran,
                          'total_berkas',    total_berkas
                      )
                      ORDER BY nomor_kontrak
                  ) AS kontrak
              FROM contract_progress
              GROUP BY kanwilid, kode_kegiatan
          ) kcs
              ON kcs.kanwilid::TEXT = fp.kanwilid::TEXT
             AND kcs.kode_kegiatan::TEXT = fp.kode_kegiatan::TEXT
          GROUP BY fp.kanwilid, fp.kode_kegiatan, kcs.total_anggaran, kcs.kontrak
      )

      -- ============================================
      -- 10. HASIL AKHIR
      -- ============================================
      SELECT
          nama_kanwil AS "Kanwil",
          kanwilid,
          kode_kegiatan,
          CASE
              WHEN kode_kegiatan::TEXT = '01' THEN 'Pembuatan ZNT'
              WHEN kode_kegiatan::TEXT = '02' THEN 'Pembaruan ZNT'
              ELSE 'Lainnya'
          END AS nama_kegiatan,
          anggaran,
          total_berkas,
          realisasi_fisik,
          seluruh_berkas_selesai_fisik,
          realisasi_qc,
          seluruh_berkas_selesai,
          detail
      FROM kanwil_progress
      WHERE kode_kegiatan::TEXT = ${kodeKegiatan}
      ORDER BY realisasi_fisik DESC NULLS LAST, realisasi_qc DESC NULLS LAST, nama_kanwil ASC;
    `;

  return toPlain<KanwilKegiatan[]>(data);
}

// Cache key menyertakan `jenis`, jadi Pembaruan & Pembuatan di-cache terpisah.
const cachedRealisasiKegiatan = cachedQuery(
  MONITORING_TAGS.realisasiKegiatan,
  queryRealisasiKegiatan,
);

export async function getRealisasiKegiatan(
  jenis: JenisKegiatan,
): Promise<KanwilKegiatan[]> {
  // Render per-request (bukan saat build); data tetap dari cache.
  await connection();
  return cachedRealisasiKegiatan(jenis);
}
