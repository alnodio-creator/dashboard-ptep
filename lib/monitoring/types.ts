// Tipe data Monitoring yang dipakai bersama oleh query server
// (lib/monitoring/sql) dan komponen client (app/Monitoring).
// File ini hanya berisi tipe, aman di-import dari Client Component.

// ======================================================
// REALISASI TAHAPAN (dipakai kegiatan & kontrak)
// ======================================================

export type SumberDataZona =
  | "Data Final Zona"
  | "Data Progress Zona"
  | "Data Zona Belum Tersedia"
  | "BELUM ADA DATA ZONA";

export type Tahapan = {
  tahapan_kegiatan_id: number;
  nama_tahapan: string;
  urutan: number;
  bobot: number;
  total_checklist: number;
  sesuai: number;
  tidak_sesuai: number;
  belum_diperiksa: number;
  target_titik: number | null;
  // Realisasi kegiatan: TEXT (COUNT::TEXT); realisasi kontrak: INTEGER
  jumlah_zona: string | number | null;
  std_sesuai: string | number | null;
  // ZONA TAHAP 5 (4, 11, 18, 26)
  sumber_data_zona?: SumberDataZona | null;
  jumlah_zona_progress?: number | null;
  zona_progress_std_sesuai?: number | null;
  zona_progress_std_khusus?: number | null;
  total_approved: number | null;
  // Realisasi kontrak: berisi realisasi QC tahapan (NUMERIC -> bisa string)
  realisasi: string | number | null;
  // REALISASI FISIK TAHAPAN (upload file)
  jumlah_file?: number | null;
  jumlah_terupload?: number | null;
  realisasi_fisik?: string | number | null;
  // TIMELINE
  masuk_tahapan_at: string | null;
  keluar_tahapan_at: string | null;
  tgl_mulai_timeline: string | null;
  tgl_selesai_timeline: string | null;
  status_mulai: string | null;
  status_selesai: string | null;
};

export type StatusFilter = "Filter Status" | "selesai" | "belum";

// ======================================================
// MONITORING PEMBARUAN / PEMBUATAN (per Kanwil)
// ======================================================

/** "02" = Pembaruan ZNT, "01" = Pembuatan ZNT */
export type JenisKegiatan = "Pembaruan" | "Pembuatan";

export type BerkasKegiatan = {
  berkas_id: number;
  no_berkas: string;
  no_kontrak: string;
  kode_kegiatan: string;
  kabupaten: string;
  anggaran: number;
  nama_anggaran: string;
  nama_perusahaan: string | null;
  skala: string;
  // Σ (persen file terunggah tahapan × bobot)
  realisasi_fisik: string | number | null;
  seluruh_tahapan_selesai_fisik: boolean;
  // Σ (persen checklist tahapan × bobot)
  realisasi_qc: string | number | null;
  seluruh_tahapan_selesai: boolean;
  // Jadwal kegiatan (tatausaha.kegiatan), cadangan bila jadwal per tahapan kosong
  tgl_mulai_kegiatan?: string | null;
  tgl_selesai_kegiatan?: string | null;
  tahapan: Tahapan[];
};

export type KanwilKegiatan = {
  kanwilid: string;
  Kanwil: string;
  kode_kegiatan: string;
  nama_kegiatan: string;
  anggaran: string | number;
  total_berkas: string | number;
  realisasi_fisik: string | number | null;
  seluruh_berkas_selesai_fisik: boolean;
  realisasi_qc: string | number | null;
  seluruh_berkas_selesai: boolean;
  detail: BerkasKegiatan[];
};

// ======================================================
// MONITORING ILASPP (per Kontrak / Perusahaan)
// ======================================================

export type BerkasKontrak = {
  berkas_id: number;
  no_berkas: string;
  kode_kegiatan: string;
  skala: string;
  kabupaten: string;
  // Σ (persen file terunggah tahapan × bobot)
  realisasi_fisik: string | number | null;
  seluruh_tahapan_selesai_fisik: boolean;
  // Σ (persen checklist tahapan × bobot)
  realisasi_qc: string | number | null;
  seluruh_tahapan_selesai: boolean;
  tahapan: Tahapan[];
};

export type KontrakIlaspp = {
  nama_perusahaan: string;
  no_kontrak: string;
  anggaran: string | number;
  kanwilid: string;
  total_berkas: number;
  realisasi_fisik: string | number | null;
  seluruh_berkas_selesai_fisik: boolean;
  realisasi_qc: string | number | null;
  seluruh_berkas_selesai: boolean;
  detail: BerkasKontrak[];
};

// ======================================================
// PROGRESS SURVEY TITIK SAMPEL ILASPP
// ======================================================

export type ProgressIlasppItem = {
  no_berkas: string | null;
  kode_kegiatan: string | null;
  tgl_mulai: string | null;
  tgl_selesai: string | null;
  nama_kegiatan: string | null;
  Kabupaten: string | null;
  berkas_id: string | null;
  nomor_kontrak: string | null;
  nama_tahapan: string | null;
  nama_perusahaan: string | null;
  penanggung_jawab: string | null;
  anggaran: string | number | null;
  target_titik: number | null;
  target_luasan: number | null;
  jumlah_zona: number | null;
  total_pertanian: string | number | null;
  total_non_pertanian: string | number | null;
  total_titik: string | number | null;
  total_approved: string | number | null;
  total_rejected: string | number | null;
  total_not_approved: string | number | null;
  total_surveyor: string | number | null;
};

// ===============================
// Monitoring Data (admin) — total nilai tanah per Nomor SK
// ===============================

export type KantorOption = {
  kantorid: string;
  nama: string;
};

export type NilaiTanahSkItem = {
  kantorid: string;
  nama: string | null;
  tahundibuat: number | null;
  nomorsk: string;
  validsampai: string | null; // ISO
  jumlah_zona: number;
  total_nilai_tanah: number;
};
