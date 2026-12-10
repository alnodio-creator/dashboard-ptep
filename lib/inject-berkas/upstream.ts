import "server-only";

/** Base URL API SIPENTA tatausaha (bisa diganti lewat env). */
export const SIPENTA_API_BASE =
  process.env.SIPENTA_API_BASE_URL ??
  "https://belajar.atrbpn.go.id/sipenta/tatausaha/apis";

export const SIPENTA_ENDPOINT = {
  login: `${SIPENTA_API_BASE}/login`,
  pertanian: `${SIPENTA_API_BASE}/surveypertanian`,
  nonpertanian: `${SIPENTA_API_BASE}/surveynonpertanian`,
} as const;

/** Baca body respons upstream: JSON bila bisa, selain itu teks. */
export async function readUpstreamBody(res: Response): Promise<unknown> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
