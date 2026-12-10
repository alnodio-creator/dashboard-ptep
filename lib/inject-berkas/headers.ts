/**
 * Pemeriksaan judul kolom (header) Excel terhadap format template titik sampel.
 * Mendeteksi kolom yang hilang, salah tulis, atau mirip, beserta saran perbaikannya.
 */
import {
  COL,
  isEmpty,
  normalizeHeader,
  type CellValue,
  type ExcelRow,
} from "./mapping";

export type TemplateHeader = {
  key: string;
  /** Judul kolom persis seperti di template Excel. */
  header: string;
  required: boolean;
  /** Akibat bila kolom tidak ada. */
  note: string;
};

export const TEMPLATE_HEADERS: TemplateHeader[] = [
  { key: COL.nomorSampel, header: "Nomor Sampel", required: false, note: "nomor urut baris dipakai" },
  { key: COL.alamat, header: "Alamat", required: false, note: 'diisi "Tidak ada alamat"' },
  { key: COL.kelurahan, header: "Kelurahan", required: false, note: 'diisi "Tidak ada kelurahan"' },
  { key: COL.kecamatan, header: "Kecamatan", required: false, note: 'diisi "Tidak ada kecamatan"' },
  { key: COL.y, header: "Y", required: true, note: "koordinat tidak bisa dihitung" },
  { key: COL.x, header: "X", required: true, note: "koordinat tidak bisa dihitung" },
  { key: COL.statusKepemilikan, header: "Status Kepemilikan", required: false, note: "dikirim kosong" },
  { key: COL.jenisData, header: "Jenis Data", required: false, note: "dikirim kosong" },
  { key: COL.tanggal, header: "Tanggal Penawaran/ Transaksi", required: true, note: "semua baris tidak siap" },
  { key: COL.harga, header: "Harga Penawaran/ Transaksi (Rp.)", required: true, note: "semua baris tidak siap" },
  { key: COL.luasTanah, header: "Luas tanah (m2)", required: true, note: "semua baris tidak siap" },
  { key: COL.lebarDepan, header: "Lebar Depan (m)", required: true, note: "semua baris tidak siap" },
  { key: COL.panjangKebelakang, header: "Panjang Kebelakang (m)", required: true, note: "semua baris tidak siap" },
  { key: COL.bentukTanah, header: "Bentuk Tanah", required: false, note: "dikirim kosong" },
  { key: COL.elevasi, header: "Elevasi dari Jalan", required: false, note: "dikirim 0" },
  { key: COL.letakTanah, header: "Letak Tanah", required: false, note: "dikirim kosong" },
  { key: COL.kelasJalan, header: "Kelas Jalan", required: false, note: "dikirim kosong" },
  { key: COL.lebarJalan, header: "Lebar Jalan", required: false, note: "dikirim 1" },
  { key: COL.aksesibilitas, header: "Aksesibilitas", required: false, note: "dikirim kosong" },
  { key: COL.drainase, header: "Drainase", required: false, note: "dikirim kosong" },
  { key: COL.utilitas, header: "Utilitas", required: false, note: "dikirim kosong" },
  { key: COL.fasilitas, header: "Fasilitas", required: false, note: "dikirim kosong" },
  { key: COL.zoning, header: "Zoning/ Peruntukan", required: true, note: "jenis survey tidak diketahui" },
  { key: COL.luasBangunan, header: "Luas Bangunan", required: false, note: "dikirim 0" },
  { key: COL.tahunPembuatan, header: "Tahun Pembuatan", required: false, note: "dikirim 2010" },
  { key: COL.tahunRenovasi, header: "Tahun Renovasi", required: false, note: "dikirim 2010" },
  { key: COL.konstruksiAtas, header: "Konstruksi Atas", required: false, note: "dikirim kosong" },
  { key: COL.konstruksiBawah, header: "Konstruksi Bawah", required: false, note: "dikirim kosong" },
  { key: COL.atap, header: "Atap", required: false, note: "dikirim kosong" },
  { key: COL.dinding, header: "Dinding", required: false, note: "dikirim kosong" },
  { key: COL.langitLangit, header: "LangitLangit", required: false, note: "dikirim kosong" },
  { key: COL.lantai, header: "Lantai", required: false, note: "dikirim kosong" },
  { key: COL.panjangPagar, header: "Panjang Pagar", required: false, note: "dikirim 0" },
  { key: COL.luasCarport, header: "Luas Carport", required: false, note: "dikirim 0" },
  { key: COL.keadaanFisik, header: "Keadaan Fisik Umumnya", required: false, note: "dikirim kosong" },
  { key: COL.biayaBangunan, header: "Biaya Per m2 bangunan", required: false, note: "dikirim 0" },
  { key: COL.responden, header: "Responden", required: false, note: 'dikirim "Pemilik Tanah"' },
  { key: COL.keterangan, header: "Keterangan", required: false, note: 'dikirim "Tidak terdapat keterangan"' },
];

export type HeaderIssue =
  /** Beda penulisan kecil (spasi/tanda baca/huruf besar) — otomatis dikenali. */
  | { kind: "renamed"; column: number; found: string; template: TemplateHeader }
  /** Judul kolom mirip tetapi tidak sama — perlu konfirmasi. */
  | { kind: "similar"; column: number; found: string; template: TemplateHeader; score: number }
  /** Kolom template tidak ditemukan sama sekali. */
  | { kind: "missing"; template: TemplateHeader }
  /** Dipetakan manual oleh pengguna. */
  | { kind: "aliased"; column: number; found: string; template: TemplateHeader };

export type HeaderAnalysis = {
  /** key template per indeks kolom Excel (null = kolom tidak dipakai). */
  keyByIndex: (string | null)[];
  issues: HeaderIssue[];
  /** Kolom Excel yang tidak dikenali (diabaikan). */
  extras: { column: number; header: string }[];
};

/** Indeks kolom 0-based → huruf kolom Excel (0 → A, 26 → AA). */
export function columnLetter(index: number) {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Hanya huruf & angka, huruf kecil: "Zoning/Peruntukan " → "zoningperuntukan". */
function loose(s: string) {
  return normalizeHeader(s).replace(/[^a-z0-9]/g, "");
}

function levenshtein(a: string, b: string) {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

function similarity(a: string, b: string) {
  const la = loose(a);
  const lb = loose(b);
  if (!la || !lb) return 0;
  // judul pendek (X, Y) hanya dicocokkan persis
  if (Math.min(la.length, lb.length) < 3) return la === lb ? 1 : 0;
  let score = 1 - levenshtein(la, lb) / Math.max(la.length, lb.length);
  // salah satu memuat yang lain, mis. "Luas tanah" vs "Luas tanah (m2)"
  if (la.includes(lb) || lb.includes(la)) score = Math.max(score, 0.8);
  return score;
}

const SIMILAR_THRESHOLD = 0.6;

/**
 * Cocokkan header Excel dengan template.
 * @param aliases pemetaan manual dari pengguna: indeks kolom → key template
 */
export function analyzeHeaders(
  rawHeaders: CellValue[],
  aliases: Record<number, string> = {},
): HeaderAnalysis {
  const headers = rawHeaders.map((h) => String(h ?? "").replace(/\s+/g, " ").trim());
  const keyByIndex: (string | null)[] = headers.map(() => null);
  const issues: HeaderIssue[] = [];
  const done = new Set<string>();

  const assign = (idx: number, t: TemplateHeader) => {
    keyByIndex[idx] = t.key;
    done.add(t.key);
  };
  const free = (idx: number) => keyByIndex[idx] === null && headers[idx] !== "";

  // 1. persis sama (abaikan spasi berlebih & huruf besar)
  for (const t of TEMPLATE_HEADERS) {
    const idx = headers.findIndex((h, i) => free(i) && normalizeHeader(h) === t.key);
    if (idx >= 0) assign(idx, t);
  }

  // 2. pemetaan manual pengguna
  for (const [idxStr, key] of Object.entries(aliases)) {
    const idx = Number(idxStr);
    const t = TEMPLATE_HEADERS.find((x) => x.key === key);
    if (t && !done.has(key) && free(idx)) {
      assign(idx, t);
      issues.push({ kind: "aliased", column: idx, found: headers[idx], template: t });
    }
  }

  // 3. beda penulisan kecil (spasi, tanda baca)
  for (const t of TEMPLATE_HEADERS) {
    if (done.has(t.key)) continue;
    const idx = headers.findIndex((h, i) => free(i) && loose(h) === loose(t.header));
    if (idx >= 0) {
      assign(idx, t);
      issues.push({ kind: "renamed", column: idx, found: headers[idx], template: t });
    }
  }

  // 4. mirip / hilang
  const suggested = new Set<number>();
  for (const t of TEMPLATE_HEADERS) {
    if (done.has(t.key)) continue;
    let best = -1;
    let bestScore = 0;
    headers.forEach((h, i) => {
      if (!free(i) || suggested.has(i)) return;
      const s = similarity(h, t.header);
      if (s > bestScore) {
        best = i;
        bestScore = s;
      }
    });
    if (best >= 0 && bestScore >= SIMILAR_THRESHOLD) {
      suggested.add(best);
      issues.push({ kind: "similar", column: best, found: headers[best], template: t, score: bestScore });
    } else {
      issues.push({ kind: "missing", template: t });
    }
  }

  const extras = headers
    .map((header, column) => ({ header, column }))
    .filter((h) => h.header && keyByIndex[h.column] === null && !suggested.has(h.column));

  return { keyByIndex, issues, extras };
}

/** Ada masalah header yang membuat data tidak bisa diinject? */
export function hasBlockingHeaderIssue(issues: HeaderIssue[]) {
  return issues.some(
    (i) => (i.kind === "missing" || i.kind === "similar") && i.template.required,
  );
}

/** Ubah sheet (array of array) menjadi baris ber-key template + hasil analisis header. */
export function sheetToRows(sheet: CellValue[][], aliases: Record<number, string> = {}) {
  const [header = [], ...body] = sheet;
  const analysis = analyzeHeaders(header, aliases);
  const rows: { excelRow: number; row: ExcelRow }[] = [];

  body.forEach((cells, i) => {
    if (cells.every((c) => isEmpty(c))) return;
    const row: ExcelRow = {};
    analysis.keyByIndex.forEach((key, idx) => {
      if (key) row[key] = cells[idx];
    });
    rows.push({ excelRow: i + 2, row });
  });

  return { rows, analysis };
}
