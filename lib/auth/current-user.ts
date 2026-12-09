import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { SESSION_COOKIE, verifySessionToken, type SessionPayload } from "./session";
import { findUserByUsername } from "./users";

/**
 * Sesi yang valid untuk request saat ini. Untuk user database, status
 * aktif & role dicek ulang supaya user yang dinonaktifkan/dihapus langsung keluar.
 */
export const getCurrentUser = cache(async (): Promise<SessionPayload | null> => {
  const store = await cookies();
  const session = verifySessionToken(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  if (session.builtin || session.supabase) return session;

  const user = await findUserByUsername(session.username);
  if (!user || !user.is_active) return null;
  return { ...session, nama: user.nama, role: user.role };
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireSuperadmin() {
  const user = await requireUser();
  if (user.role !== "superadmin") redirect("/admin");
  return user;
}
