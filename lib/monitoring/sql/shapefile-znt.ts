import "server-only";

import { prismaZonaNilaiTanah } from "@/lib/prisma";
import type { DbfField, PolygonGeometry, ShapeFeature } from "@/lib/export/shapefile";
import { unstable_cache } from "next/cache";

type ColumnInfo = {
  column_name: string;
  data_type: string;
  numeric_scale: number | null;
};

/** Kolom atribut peta.zonanilaitanah (tanpa geometri) — di-cache 24 jam. */
const getZntColumns = unstable_cache(
  async () =>
    prismaZonaNilaiTanah.$queryRaw<ColumnInfo[]>`
      SELECT column_name, data_type, numeric_scale::int AS numeric_scale
      FROM information_schema.columns
      WHERE table_schema = 'peta' AND table_name = 'zonanilaitanah'
        AND udt_name NOT IN ('geometry', 'geography', 'bytea')
      ORDER BY ordinal_position
    `,
  ["znt-columns"],
  { revalidate: 60 * 60 * 24 },
);

const NUMERIC = new Set(["numeric", "integer", "bigint", "smallint", "real", "double precision"]);
const DATE = new Set(["date", "timestamp without time zone", "timestamp with time zone"]);

function toField(col: ColumnInfo): DbfField {
  if (NUMERIC.has(col.data_type)) {
    const isInt = ["integer", "bigint", "smallint"].includes(col.data_type);
    const decimals = isInt ? 0 : (col.numeric_scale ?? (col.data_type === "numeric" ? 0 : 6));
    return { source: col.column_name, type: "N", decimals: Math.min(decimals, 8) };
  }
  if (DATE.has(col.data_type)) return { source: col.column_name, type: "D" };
  return { source: col.column_name, type: "C" };
}

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;

/**
 * Seluruh zona (z.*) untuk satu kantor + tahun dibuat + Nomor SK,
 * siap ditulis menjadi shapefile.
 */
export async function getZntFeatures(
  kantorid: string,
  tahundibuat: number | null,
  nomorsk: string,
): Promise<{ fields: DbfField[]; features: ShapeFeature[] }> {
  const columns = await getZntColumns();
  const fields = columns.map(toField);

  // Nama kolom berasal dari katalog database (bukan input user); nilai filter
  // tetap dikirim sebagai parameter.
  const select = columns
    .map((c) => `z.${quoteIdent(c.column_name)}::text AS ${quoteIdent(c.column_name)}`)
    .join(", ");

  const rows = await prismaZonaNilaiTanah.$queryRawUnsafe<Record<string, string | null>[]>(
    `SELECT ${select},
            ST_AsGeoJSON(ST_ForcePolygonCW(z.batas), 9) AS "__geojson"
     FROM peta.zonanilaitanah z
     WHERE z.kantorid = $1
       AND z.tahundibuat IS NOT DISTINCT FROM $2::numeric
       AND z.nomorsk = $3
     ORDER BY z.nomorzone`,
    kantorid,
    tahundibuat,
    nomorsk,
  );

  const features: ShapeFeature[] = rows.map(({ __geojson, ...properties }) => {
    let geometry: PolygonGeometry | null = null;
    if (__geojson) {
      const parsed = JSON.parse(__geojson) as { type: string };
      if (parsed.type === "Polygon" || parsed.type === "MultiPolygon")
        geometry = parsed as PolygonGeometry;
    }
    return { geometry, properties };
  });

  return { fields, features };
}
