import { COL } from "./mapping";

export type ColumnType = "text" | "number" | "date" | "zoning";

export type EditableColumn = {
  key: string;
  label: string;
  type: ColumnType;
  /** Lebar kolom (px). */
  width: number;
};

/** Kolom Excel yang dipakai mapping dan bisa diedit di tabel pratinjau. */
export const EDITABLE_COLUMNS: EditableColumn[] = [
  { key: COL.zoning, label: "Zoning/ Peruntukan", type: "zoning", width: 150 },
  { key: COL.nomorSampel, label: "Nomor Sampel", type: "text", width: 110 },
  { key: COL.x, label: "X", type: "number", width: 140 },
  { key: COL.y, label: "Y", type: "number", width: 140 },
  { key: COL.alamat, label: "Alamat", type: "text", width: 240 },
  { key: COL.kelurahan, label: "Kelurahan", type: "text", width: 170 },
  { key: COL.kecamatan, label: "Kecamatan", type: "text", width: 170 },
  { key: COL.statusKepemilikan, label: "Status Kepemilikan", type: "text", width: 130 },
  { key: COL.jenisData, label: "Jenis Data", type: "text", width: 130 },
  { key: COL.tanggal, label: "Tanggal Penawaran/ Transaksi", type: "date", width: 160 },
  { key: COL.harga, label: "Harga Penawaran/ Transaksi (Rp.)", type: "number", width: 160 },
  { key: COL.luasTanah, label: "Luas tanah (m2)", type: "number", width: 120 },
  { key: COL.lebarDepan, label: "Lebar Depan (m)", type: "number", width: 120 },
  { key: COL.panjangKebelakang, label: "Panjang Kebelakang (m)", type: "number", width: 130 },
  { key: COL.bentukTanah, label: "Bentuk Tanah", type: "text", width: 150 },
  { key: COL.elevasi, label: "Elevasi dari Jalan", type: "text", width: 140 },
  { key: COL.letakTanah, label: "Letak Tanah", type: "text", width: 130 },
  { key: COL.kelasJalan, label: "Kelas Jalan", type: "text", width: 130 },
  { key: COL.lebarJalan, label: "Lebar Jalan", type: "number", width: 110 },
  { key: COL.aksesibilitas, label: "Aksesibilitas", type: "text", width: 130 },
  { key: COL.drainase, label: "Drainase", type: "text", width: 120 },
  { key: COL.utilitas, label: "Utilitas (pisah koma)", type: "text", width: 220 },
  { key: COL.fasilitas, label: "Fasilitas (pisah koma)", type: "text", width: 220 },
  { key: COL.responden, label: "Responden", type: "text", width: 170 },
  { key: COL.luasBangunan, label: "Luas Bangunan", type: "number", width: 120 },
  { key: COL.tahunPembuatan, label: "Tahun Pembuatan", type: "number", width: 120 },
  { key: COL.tahunRenovasi, label: "Tahun Renovasi", type: "number", width: 120 },
  { key: COL.konstruksiAtas, label: "Konstruksi Atas", type: "text", width: 140 },
  { key: COL.konstruksiBawah, label: "Konstruksi Bawah", type: "text", width: 140 },
  { key: COL.atap, label: "Atap", type: "text", width: 120 },
  { key: COL.dinding, label: "Dinding", type: "text", width: 120 },
  { key: COL.langitLangit, label: "Langit-langit", type: "text", width: 120 },
  { key: COL.lantai, label: "Lantai", type: "text", width: 120 },
  { key: COL.panjangPagar, label: "Panjang Pagar", type: "number", width: 120 },
  { key: COL.luasCarport, label: "Luas Carport", type: "number", width: 120 },
  { key: COL.keadaanFisik, label: "Keadaan Fisik Umumnya", type: "text", width: 150 },
  { key: COL.biayaBangunan, label: "Biaya Per m2 bangunan", type: "number", width: 150 },
  { key: COL.keterangan, label: "Keterangan", type: "text", width: 220 },
];
