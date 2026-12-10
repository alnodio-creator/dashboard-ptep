/** Helper membaca respons proxy API SIPENTA (client). */

export type ApiProxyResponse = {
  ok?: boolean;
  status?: number;
  body?: unknown;
  message?: string;
};

export type SendResult = {
  state: "sending" | "success" | "failed";
  status?: number;
  message?: string;
  body?: unknown;
};

/** Berkas tujuan inject: satu token untuk satu nomor berkas. */
export type InjectTarget = {
  id: string;
  nik: string;
  token: string;
  noBerkas: string;
  loginLoading?: boolean;
  loginBody?: unknown;
};

export function newTarget(): InjectTarget {
  return {
    id: Math.random().toString(36).slice(2, 10),
    nik: "",
    token: "",
    noBerkas: "",
  };
}

export function isTargetReady(t: InjectTarget) {
  return !!(t.token.trim() && t.noBerkas.trim());
}

/** Cari nilai token di respons login (bentuk respons belum pasti). */
export function findToken(body: unknown, depth = 0): string | null {
  if (!body || typeof body !== "object" || depth > 4) return null;
  const entries = Object.entries(body as Record<string, unknown>);
  for (const [key, value] of entries) {
    if (/token/i.test(key) && typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  for (const [, value] of entries) {
    const found = findToken(value, depth + 1);
    if (found) return found;
  }
  return null;
}

/** Ambil pesan yang bisa dibaca dari respons API. */
export function readMessage(body: unknown): string {
  if (typeof body === "string") return body.slice(0, 300);
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    for (const k of ["message", "msg", "pesan", "error", "keterangan"]) {
      if (typeof b[k] === "string") return b[k] as string;
    }
    return JSON.stringify(body).slice(0, 300);
  }
  return "";
}

/** Respons 2xx yang isinya menyatakan gagal (status: false, success: false). */
export function bodySaysFailed(body: unknown) {
  if (!body || typeof body !== "object") return false;
  const b = body as Record<string, unknown>;
  return b.status === false || b.success === false || b.error === true;
}
