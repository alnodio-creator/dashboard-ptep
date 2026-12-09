/**
 * Penulis ESRI Shapefile (Polygon) minimal: .shp, .shx, .dbf, .prj, .cpg.
 * Ring luar harus searah jarum jam & ring dalam berlawanan (pakai
 * ST_ForcePolygonCW di PostGIS sebelum dikirim ke sini).
 */

export type PolygonGeometry =
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "MultiPolygon"; coordinates: number[][][][] };

export type DbfFieldType = "C" | "N" | "D";

export type DbfField = {
  /** nama kolom sumber */
  source: string;
  type: DbfFieldType;
  /** untuk N: jumlah digit desimal */
  decimals?: number;
};

export type ShapeFeature = {
  geometry: PolygonGeometry | null;
  /** nilai atribut dalam bentuk teks (atau null) */
  properties: Record<string, string | null>;
};

export const WGS84_PRJ =
  'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]';

const SHAPE_NULL = 0;
const SHAPE_POLYGON = 5;

function ringsOf(geometry: PolygonGeometry | null): number[][][] {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return geometry.coordinates;
  if (geometry.type === "MultiPolygon") return geometry.coordinates.flat();
  return [];
}

type Box = [number, number, number, number];

function bboxOf(rings: number[][][]): Box {
  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
  for (const ring of rings)
    for (const [x, y] of ring) {
      if (x < xmin) xmin = x;
      if (y < ymin) ymin = y;
      if (x > xmax) xmax = x;
      if (y > ymax) ymax = y;
    }
  return [xmin, ymin, xmax, ymax];
}

function writeHeader(buf: Buffer, fileLengthWords: number, box: Box) {
  buf.writeInt32BE(9994, 0);
  buf.writeInt32BE(fileLengthWords, 24);
  buf.writeInt32LE(1000, 28);
  buf.writeInt32LE(SHAPE_POLYGON, 32);
  buf.writeDoubleLE(box[0], 36);
  buf.writeDoubleLE(box[1], 44);
  buf.writeDoubleLE(box[2], 52);
  buf.writeDoubleLE(box[3], 60);
}

function buildShpShx(features: ShapeFeature[]) {
  const records: Buffer[] = [];
  const index: [number, number][] = []; // [offsetWords, contentWords]
  let offsetWords = 50;
  const total: Box = [Infinity, Infinity, -Infinity, -Infinity];

  features.forEach((feature, i) => {
    const rings = ringsOf(feature.geometry).filter((r) => r.length >= 4);
    let content: Buffer;

    if (rings.length === 0) {
      content = Buffer.alloc(4);
      content.writeInt32LE(SHAPE_NULL, 0);
    } else {
      const numPoints = rings.reduce((n, r) => n + r.length, 0);
      content = Buffer.alloc(44 + 4 * rings.length + 16 * numPoints);
      const box = bboxOf(rings);
      total[0] = Math.min(total[0], box[0]);
      total[1] = Math.min(total[1], box[1]);
      total[2] = Math.max(total[2], box[2]);
      total[3] = Math.max(total[3], box[3]);

      content.writeInt32LE(SHAPE_POLYGON, 0);
      box.forEach((v, k) => content.writeDoubleLE(v, 4 + k * 8));
      content.writeInt32LE(rings.length, 36);
      content.writeInt32LE(numPoints, 40);
      let pos = 44;
      let start = 0;
      for (const ring of rings) {
        content.writeInt32LE(start, pos);
        pos += 4;
        start += ring.length;
      }
      for (const ring of rings)
        for (const [x, y] of ring) {
          content.writeDoubleLE(x, pos);
          content.writeDoubleLE(y, pos + 8);
          pos += 16;
        }
    }

    const header = Buffer.alloc(8);
    header.writeInt32BE(i + 1, 0);
    header.writeInt32BE(content.length / 2, 4);
    records.push(header, content);
    index.push([offsetWords, content.length / 2]);
    offsetWords += 4 + content.length / 2;
  });

  const box: Box = Number.isFinite(total[0]) ? total : [0, 0, 0, 0];

  const shpHeader = Buffer.alloc(100);
  writeHeader(shpHeader, offsetWords, box);
  const shp = Buffer.concat([shpHeader, ...records]);

  const shx = Buffer.alloc(100 + 8 * index.length);
  writeHeader(shx, 50 + 4 * index.length, box);
  index.forEach(([off, len], i) => {
    shx.writeInt32BE(off, 100 + i * 8);
    shx.writeInt32BE(len, 104 + i * 8);
  });

  return { shp, shx };
}

/** Potong string UTF-8 tanpa memecah karakter multi-byte. */
function utf8Truncate(value: string, maxBytes: number): Buffer {
  let buf = Buffer.from(value, "utf8");
  if (buf.length <= maxBytes) return buf;
  let end = maxBytes;
  while (end > 0 && (buf[end] & 0xc0) === 0x80) end--;
  buf = buf.subarray(0, end);
  return buf;
}

/** Nama kolom DBF maksimal 10 karakter & unik. */
function dbfNames(fields: DbfField[]): string[] {
  const used = new Set<string>();
  return fields.map((f) => {
    const base = f.source.replace(/[^A-Za-z0-9_]/g, "_").slice(0, 10) || "field";
    let name = base;
    let n = 1;
    while (used.has(name.toLowerCase())) {
      const suffix = String(n++);
      name = base.slice(0, 10 - suffix.length) + suffix;
    }
    used.add(name.toLowerCase());
    return name;
  });
}

function formatNumber(raw: string | null, decimals: number): string | null {
  if (raw == null || raw === "") return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  return decimals > 0 ? num.toFixed(decimals) : String(Math.round(num));
}

function formatDate(raw: string | null): string | null {
  if (!raw) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  return m ? `${m[1]}${m[2]}${m[3]}` : null;
}

function buildDbf(fields: DbfField[], features: ShapeFeature[]): Buffer {
  const names = dbfNames(fields);

  // Nilai per kolom sudah diformat, lalu tentukan lebar kolom dari data.
  const values = features.map((f) =>
    fields.map((field) => {
      const raw = f.properties[field.source] ?? null;
      if (field.type === "N") return formatNumber(raw, field.decimals ?? 0);
      if (field.type === "D") return formatDate(raw);
      return raw;
    }),
  );

  const lengths = fields.map((field, c) => {
    if (field.type === "D") return 8;
    let max = 1;
    for (const row of values) {
      const v = row[c];
      if (v != null) max = Math.max(max, Buffer.byteLength(v, "utf8"));
    }
    return field.type === "N" ? Math.min(Math.max(max, 1), 20) : Math.min(max, 254);
  });

  const headerLength = 32 + 32 * fields.length + 1;
  const recordLength = 1 + lengths.reduce((a, b) => a + b, 0);
  const buf = Buffer.alloc(headerLength + recordLength * features.length + 1, 0x20);

  const now = new Date();
  buf.fill(0, 0, headerLength);
  buf.writeUInt8(0x03, 0);
  buf.writeUInt8(now.getFullYear() - 1900, 1);
  buf.writeUInt8(now.getMonth() + 1, 2);
  buf.writeUInt8(now.getDate(), 3);
  buf.writeUInt32LE(features.length, 4);
  buf.writeUInt16LE(headerLength, 8);
  buf.writeUInt16LE(recordLength, 10);

  fields.forEach((field, i) => {
    const pos = 32 + i * 32;
    buf.write(names[i], pos, "ascii");
    buf.write(field.type, pos + 11, "ascii");
    buf.writeUInt8(lengths[i], pos + 16);
    buf.writeUInt8(field.type === "N" ? (field.decimals ?? 0) : 0, pos + 17);
  });
  buf.writeUInt8(0x0d, headerLength - 1);

  let pos = headerLength;
  for (const row of values) {
    buf.write(" ", pos, "ascii"); // tidak dihapus
    let col = pos + 1;
    fields.forEach((field, c) => {
      const len = lengths[c];
      const v = row[c];
      if (v != null) {
        const bytes = utf8Truncate(v, len);
        if (field.type === "N") bytes.copy(buf, col + len - bytes.length); // rata kanan
        else bytes.copy(buf, col);
      }
      col += len;
    });
    pos += recordLength;
  }
  buf.writeUInt8(0x1a, buf.length - 1);
  return buf;
}

export function buildShapefile(
  baseName: string,
  fields: DbfField[],
  features: ShapeFeature[],
  prj: string = WGS84_PRJ,
) {
  const { shp, shx } = buildShpShx(features);
  return [
    { name: `${baseName}.shp`, data: shp },
    { name: `${baseName}.shx`, data: shx },
    { name: `${baseName}.dbf`, data: buildDbf(fields, features) },
    { name: `${baseName}.prj`, data: Buffer.from(prj) },
    { name: `${baseName}.cpg`, data: Buffer.from("UTF-8") },
  ];
}
