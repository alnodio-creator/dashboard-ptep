/**
 * Mapping baris Excel titik sampel → payload API SIPENTA
 * (surveypertanian / surveynonpertanian). Dipakai di sisi client.
 */
import { toLatLon, type Projection } from "./coordinate";

export type JenisSurvey = "pertanian" | "nonpertanian";

export type CellValue = string | number | boolean | Date | null | undefined;

/** Baris Excel dengan key = judul kolom yang sudah dinormalisasi. */
export type ExcelRow = Record<string, CellValue>;

export type InjectSettings = {
  provinsi: string;
  kotaKab: string;
  jarak: string;
  namaResponden: string;
  alamatResponden: string;
  notelpResponden: string;
  projection: Projection;
};

export type MappedRow = {
  /** Nomor baris di Excel (header = baris 1). */
  excelRow: number;
  nomorSampel: string;
  alamat: string;
  kelurahan: string;
  jenis: JenisSurvey | null;
  koordinat: string | null;
  harga: string;
  errors: string[];
  /** Kolom (key ter-normalisasi) yang menyebabkan kesalahan. */
  errorFields: string[];
  lat: number | null;
  lon: number | null;
  /** Data siap kirim; no_berkas ditambahkan per berkas tujuan saat inject. */
  payload: { data: Record<string, unknown> } | null;
};

/* ------------------------------------------------------------------ */
/* Baca kolom                                                          */
/* ------------------------------------------------------------------ */

/** "Harga Penawaran/ Transaksi (Rp.)    " → "harga penawaran/ transaksi (rp.)" */
export function normalizeHeader(header: unknown) {
  return String(header ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export const COL = {
  nomorSampel: "nomor sampel",
  alamat: "alamat",
  kelurahan: "kelurahan",
  kecamatan: "kecamatan",
  x: "x",
  y: "y",
  statusKepemilikan: "status kepemilikan",
  jenisData: "jenis data",
  tanggal: "tanggal penawaran/ transaksi",
  harga: "harga penawaran/ transaksi (rp.)",
  luasTanah: "luas tanah (m2)",
  lebarDepan: "lebar depan (m)",
  panjangKebelakang: "panjang kebelakang (m)",
  bentukTanah: "bentuk tanah",
  elevasi: "elevasi dari jalan",
  letakTanah: "letak tanah",
  kelasJalan: "kelas jalan",
  lebarJalan: "lebar jalan",
  aksesibilitas: "aksesibilitas",
  drainase: "drainase",
  utilitas: "utilitas",
  fasilitas: "fasilitas",
  zoning: "zoning/ peruntukan",
  luasBangunan: "luas bangunan",
  tahunPembuatan: "tahun pembuatan",
  tahunRenovasi: "tahun renovasi",
  konstruksiAtas: "konstruksi atas",
  konstruksiBawah: "konstruksi bawah",
  atap: "atap",
  dinding: "dinding",
  langitLangit: "langitlangit",
  lantai: "lantai",
  panjangPagar: "panjang pagar",
  luasCarport: "luas carport",
  keadaanFisik: "keadaan fisik umumnya",
  biayaBangunan: "biaya per m2 bangunan",
  responden: "responden",
  keterangan: "keterangan",
} as const;

/* ------------------------------------------------------------------ */
/* Helper pembersih nilai                                              */
/* ------------------------------------------------------------------ */

export function isEmpty(v: CellValue) {
  if (v === null || v === undefined) return true;
  if (typeof v === "number") return Number.isNaN(v);
  if (typeof v === "string") return v.trim() === "";
  return false;
}

export function cleanText(v: CellValue, fallback = "") {
  if (isEmpty(v)) return fallback;
  const s = String(v).trim();
  return ["nan", "none", "-"].includes(s.toLowerCase()) ? fallback : s;
}

/** Angka dari Excel / teks berformat Indonesia ("1.500,50", "50,5"). */
export function cleanNumeric(v: CellValue, fallback = 0) {
  if (isEmpty(v)) return fallback;
  if (typeof v === "number") return v;
  let s = String(v).trim();
  if (["-", "nan", "none"].includes(s.toLowerCase())) return fallback;

  if (s.includes(",") && s.includes(".")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  } else if (s.includes(".")) {
    const parts = s.split(".");
    // "1.500" → anggap titik pemisah ribuan
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      s = s.replace(/\./g, "");
    }
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : fallback;
}

/** Angka ukuran (luas, lebar, ...) sebagai string, mis. "150" atau "12.5". */
function numberString(v: CellValue): string | null {
  if (isEmpty(v)) return null;
  const n = cleanNumeric(v, NaN);
  return Number.isFinite(n) ? String(n) : null;
}

function formatTahun(v: CellValue, fallback = 2010) {
  const n = Math.trunc(cleanNumeric(v, NaN));
  return n >= 1000 && n <= 9999 ? n : fallback;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** Format tanggal "19 Nov 2026" (setara strftime("%d %b %Y")). */
function formatTanggal(v: CellValue): string | null {
  if (isEmpty(v)) return null;
  let d: Date | null = null;
  if (v instanceof Date) d = v;
  else if (typeof v === "number") {
    // serial date Excel
    d = new Date(Math.round((v - 25569) * 86400000));
  } else {
    const s = String(v).trim();
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    d = dmy
      ? new Date(Date.UTC(+dmy[3], +dmy[2] - 1, +dmy[1]))
      : new Date(`${s}${/^\d{4}-\d{2}-\d{2}$/.test(s) ? "T00:00:00Z" : ""}`);
  }
  if (!d || Number.isNaN(d.getTime())) return null;
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${dd} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function splitList(v: CellValue) {
  const s = cleanText(v);
  if (!s) return [];
  return s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

function single<K extends string, T extends string>(
  v: CellValue,
  nameKey: K,
  ketKey: T,
) {
  const s = cleanText(v);
  return s ? [{ [nameKey]: s, [ketKey]: "" }] : [];
}

/* ------------------------------------------------------------------ */
/* Mapping utama                                                       */
/* ------------------------------------------------------------------ */

export function mapRow(
  excelRow: number,
  row: ExcelRow,
  settings: InjectSettings,
): MappedRow {
  const errors: string[] = [];
  const errorFields: string[] = [];
  const addError = (message: string, ...fields: string[]) => {
    errors.push(message);
    errorFields.push(...fields);
  };
  const get = (key: string) => row[key];

  const zoning = cleanNumeric(get(COL.zoning), NaN);
  // 1 = non pertanian, 2 = pertanian
  const jenis: JenisSurvey | null =
    zoning === 1 ? "nonpertanian" : zoning === 2 ? "pertanian" : null;
  if (!jenis)
    addError(
      `Zoning/Peruntukan harus 1 (non pertanian) atau 2 (pertanian), bukan "${cleanText(get(COL.zoning), "kosong")}"`,
      COL.zoning,
    );

  // Koordinat
  let koordinat: string | null = null;
  let latOut: number | null = null;
  let lonOut: number | null = null;
  const x = cleanNumeric(get(COL.x), NaN);
  const y = cleanNumeric(get(COL.y), NaN);
  if (Number.isFinite(x) && Number.isFinite(y)) {
    const { lat, lon } = toLatLon(x, y, settings.projection);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      koordinat = `${lat.toFixed(11)},${lon.toFixed(11)}`;
      latOut = lat;
      lonOut = lon;
    } else {
      addError("Koordinat di luar jangkauan, cek pilihan proyeksi", COL.x, COL.y);
    }
  } else {
    addError("Koordinat X/Y kosong", COL.x, COL.y);
  }

  const tgl = formatTanggal(get(COL.tanggal));
  if (!tgl)
    addError("Tanggal Penawaran/Transaksi kosong atau tidak valid", COL.tanggal);

  const luasTanah = numberString(get(COL.luasTanah));
  if (!luasTanah) addError("Luas tanah kosong", COL.luasTanah);

  const lebarDepan = numberString(get(COL.lebarDepan));
  if (!lebarDepan || lebarDepan === "0")
    addError("Lebar depan kosong/0", COL.lebarDepan);

  const panjang = numberString(get(COL.panjangKebelakang));
  if (!panjang || panjang === "0")
    addError("Panjang kebelakang kosong/0", COL.panjangKebelakang);


  const kecamatan = cleanText(get(COL.kecamatan), "Tidak ada kecamatan");
  const kelurahan = cleanText(get(COL.kelurahan), "Tidak ada kelurahan");
  const alamat = cleanText(get(COL.alamat), "Tidak ada alamat");
  const jenisData = cleanText(get(COL.jenisData));
  const hargaNum = Math.round(cleanNumeric(get(COL.harga), 0));
  if (!(hargaNum > 0))
    addError("Harga Penawaran/Transaksi kosong atau 0", COL.harga);
  const bentuk = cleanText(get(COL.bentukTanah));

  const base = {
    koordinat_titik: koordinat,
    koordinat_take_titik: koordinat,
    jarak: settings.jarak || "5",
    provinsi: settings.provinsi,
    kota_kab: settings.kotaKab,
    kecamatan,
    kelurahan_desa: kelurahan,
    alamat,
    status_kepemilikan: cleanText(get(COL.statusKepemilikan)),
    jenis_data: jenisData,
    tgl_transaksi_penawaran: tgl,
    responden: cleanText(get(COL.responden), "Pemilik Tanah"),
    nama_responden: settings.namaResponden,
    alamat_responden: settings.alamatResponden,
    notelp_responden: settings.notelpResponden,
    luas_tanah: luasTanah,
    bentuk_tanah: bentuk ? { nama_bentuk: bentuk, keterangan_bentuk: "" } : [],
    lebar_depan: lebarDepan,
    panjang_kebelakang: panjang,
    kelas_jalan: cleanText(get(COL.kelasJalan)),
    aksesibilitas: cleanText(get(COL.aksesibilitas)),
    drainase: cleanText(get(COL.drainase)),
    utilitas: splitList(get(COL.utilitas)).map((u) => ({
      nama_utilitas: u,
      keterangan_utilitas: "",
    })),
    keterangan: cleanText(get(COL.keterangan), "Tidak terdapat keterangan"),
  };

  let data: Record<string, unknown> | null = null;

  if (jenis === "pertanian") {
    data = {
      ...base,
      harga_jualbeli: String(hargaNum),
      kemiringan_tanah: "0-8%",
      komoditas: [],
      kesesuaian_komoditas: "Sangat Sesuai",
      lebar_jalan: numberString(get(COL.lebarJalan)) ?? "1",
      irigasi: "Baik",
    };
  } else if (jenis === "nonpertanian") {
    const letak = cleanText(get(COL.letakTanah));
    const panjangPagar = numberString(get(COL.panjangPagar));
    data = {
      ...base,
      harga_jualbeli: hargaNum,
      letak_tanah: letak ? { nama_letak: letak, keterangan_letak: "" } : [],
      lebar_jalan: cleanNumeric(get(COL.lebarJalan), 1),
      keadaan_fisik: cleanText(get(COL.keadaanFisik)),
      biaya_bangunan: Math.trunc(cleanNumeric(get(COL.biayaBangunan), 0)),
      kesimpulan: "Data Lengkap",
      elevasi: cleanNumeric(get(COL.elevasi), 0),
      zoning_nama_zoning: String(zoning),
      zoning_keterangan_zoning: "",
      luas_bangunan: cleanNumeric(get(COL.luasBangunan), 0),
      jenis_bangunan_nama_bangunan: "Komersial",
      jenis_bangunan_keterangan_bangunan: "",
      tahun_pembuatan: formatTahun(get(COL.tahunPembuatan)),
      tahun_renovasi: formatTahun(get(COL.tahunRenovasi)),
      panjang_pagar: panjangPagar && panjangPagar !== "0" ? panjangPagar : "0",
      lebar_carport: "2",
      panjang_carport: "4",
      luas_carport: cleanNumeric(get(COL.luasCarport), 0),
      fasilitas: splitList(get(COL.fasilitas)).map((f) => ({
        nama_fasilitas: f,
        keterangan_fasilitas: "",
      })),
      konstruksi_atas: single(
        get(COL.konstruksiAtas),
        "nama_konstruksiatas",
        "keterangan_konstruksiatas",
      ),
      konstruksi_bawah: single(
        get(COL.konstruksiBawah),
        "nama_konstruksibawah",
        "keterangan_konstruksibawah",
      ),
      atap: single(get(COL.atap), "nama_atap", "keterangan_atap"),
      dinding: single(get(COL.dinding), "nama_dinding", "keterangan_dinding"),
      langit_langit: single(
        get(COL.langitLangit),
        "nama_langit",
        "keterangan_langit",
      ),
      lantai: single(get(COL.lantai), "nama_lantai", "keterangan_lantai"),
      lantai_tingkat: [],
      pagar: [],
      pintu_jendela: [],
      komponenfasilitas: [],
    };
  }

  return {
    excelRow,
    nomorSampel: cleanText(get(COL.nomorSampel), String(excelRow - 1)),
    alamat,
    kelurahan,
    jenis,
    koordinat,
    harga: hargaNum.toLocaleString("id-ID"),
    errors,
    errorFields,
    lat: latOut,
    lon: lonOut,
    payload:
      errors.length === 0 && data
        ? { data }
        : null,
  };
}
