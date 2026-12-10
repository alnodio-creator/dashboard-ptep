import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { SIPENTA_ENDPOINT, readUpstreamBody } from "@/lib/inject-berkas/upstream";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  token: z.string().trim().min(1, "Token kosong"),
  jenis: z.enum(["pertanian", "nonpertanian"]),
  payload: z.object({
    no_berkas: z.string().trim().min(1, "Nomor berkas kosong"),
    data: z.record(z.string(), z.unknown()),
  }),
});

/** Kirim satu titik sampel ke API surveypertanian / surveynonpertanian. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ message: "Sesi berakhir, silakan login ulang" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? "Body tidak valid" },
      { status: 400 },
    );
  }

  const { token, jenis, payload } = parsed.data;

  try {
    const res = await fetch(SIPENTA_ENDPOINT[jenis], {
      method: "POST",
      headers: { token, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    const body = await readUpstreamBody(res);
    return NextResponse.json({ ok: res.ok, status: res.status, body });
  } catch (err) {
    console.error("Inject SIPENTA gagal", err);
    return NextResponse.json(
      { message: "Tidak dapat terhubung ke API SIPENTA" },
      { status: 502 },
    );
  }
}
