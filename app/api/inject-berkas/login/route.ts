import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { SIPENTA_ENDPOINT, readUpstreamBody } from "@/lib/inject-berkas/upstream";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  nik: z.string().trim().regex(/^\d{16}$/, "NIK harus 16 digit angka"),
});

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

  try {
    const res = await fetch(SIPENTA_ENDPOINT.login, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ nik: parsed.data.nik }),
      cache: "no-store",
    });
    const body = await readUpstreamBody(res);
    return NextResponse.json({ ok: res.ok, status: res.status, body });
  } catch (err) {
    console.error("Login SIPENTA gagal", err);
    return NextResponse.json(
      { message: "Tidak dapat terhubung ke API SIPENTA" },
      { status: 502 },
    );
  }
}
