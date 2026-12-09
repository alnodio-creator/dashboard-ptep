import { getCurrentUser } from "@/lib/auth/current-user";
import { buildShapefile } from "@/lib/export/shapefile";
import { createZip } from "@/lib/export/zip";
import { getZntFeatures } from "@/lib/monitoring/sql/shapefile-znt";
import { NextRequest, NextResponse } from "next/server";

const safeName = (value: string) =>
  value.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");

/**
 * GET /api/monitoring-data/shapefile?kantorid=&tahun=&nomorsk=&nama=
 * Mengunduh ZIP berisi shapefile ZNT untuk satu baris Monitoring Data.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { message: "Unauthorized. Silakan login terlebih dahulu." },
      { status: 401 },
    );
  }

  const params = request.nextUrl.searchParams;
  const kantorid = params.get("kantorid")?.trim() ?? "";
  const nomorsk = params.get("nomorsk")?.trim() ?? "";
  const tahunParam = params.get("tahun")?.trim() ?? "";
  const tahun = tahunParam === "" ? null : Number(tahunParam);
  const nama = params.get("nama")?.trim() ?? "";

  if (!kantorid || !nomorsk || (tahun !== null && !Number.isFinite(tahun))) {
    return NextResponse.json({ message: "Parameter tidak lengkap" }, { status: 400 });
  }

  try {
    const { fields, features } = await getZntFeatures(kantorid, tahun, nomorsk);
    if (features.length === 0) {
      return NextResponse.json({ message: "Data zona tidak ditemukan" }, { status: 404 });
    }

    const baseName =
      safeName(`ZNT_${nama.replace(/^Kantor Pertanahan\s+/i, "")}_${tahun ?? ""}_${nomorsk}`).slice(0, 120) ||
      "ZNT";
    const zip = createZip(buildShapefile(baseName, fields, features));

    return new NextResponse(new Uint8Array(zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${baseName}.zip"`,
        "Content-Length": String(zip.length),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Gagal membuat shapefile:", error);
    return NextResponse.json({ message: "Gagal membuat shapefile" }, { status: 500 });
  }
}
