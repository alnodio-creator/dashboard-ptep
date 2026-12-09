import { prismaPenilaianTanah as db } from "@/lib/prisma";
import type { UserRole } from "./session";

export type AppUser = {
  id: number;
  username: string;
  nama: string;
  role: UserRole;
  is_active: boolean;
  created_at: Date;
  created_by: string | null;
  last_login: Date | null;
};

type AppUserWithHash = AppUser & { password_hash: string };

/** Akun superadmin bawaan — tidak disimpan di database. */
export const BUILTIN_ADMIN = {
  username: process.env.ADMIN_USERNAME ?? "dashboardptep",
  password: process.env.ADMIN_PASSWORD ?? "dashboardptep",
  nama: "Super Administrator",
};

let tableReady: Promise<void> | null = null;

/** Membuat tabel dashboard.app_users jika belum ada (sekali per proses). */
export function ensureUsersTable() {
  tableReady ??= (async () => {
    await db.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS dashboard`);
    await db.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS dashboard.app_users (
        id            SERIAL PRIMARY KEY,
        username      VARCHAR(50)  NOT NULL UNIQUE,
        nama          VARCHAR(100) NOT NULL,
        password_hash TEXT         NOT NULL,
        role          VARCHAR(20)  NOT NULL DEFAULT 'admin'
                      CHECK (role IN ('superadmin', 'admin')),
        is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
        created_by    VARCHAR(50),
        created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
        last_login    TIMESTAMPTZ
      )`);
  })().catch((err) => {
    tableReady = null; // coba lagi di request berikutnya
    throw err;
  });
  return tableReady;
}

export async function listUsers(): Promise<AppUser[]> {
  await ensureUsersTable();
  return db.$queryRaw<AppUser[]>`
    SELECT id, username, nama, role, is_active, created_at, created_by, last_login
    FROM dashboard.app_users ORDER BY created_at DESC`;
}

export async function findUserByUsername(
  username: string,
): Promise<AppUserWithHash | null> {
  await ensureUsersTable();
  const rows = await db.$queryRaw<AppUserWithHash[]>`
    SELECT * FROM dashboard.app_users WHERE LOWER(username) = LOWER(${username}) LIMIT 1`;
  return rows[0] ?? null;
}

export async function createUser(input: {
  username: string;
  nama: string;
  passwordHash: string;
  role: UserRole;
  createdBy: string;
}) {
  await ensureUsersTable();
  await db.$executeRaw`
    INSERT INTO dashboard.app_users (username, nama, password_hash, role, created_by)
    VALUES (${input.username}, ${input.nama}, ${input.passwordHash}, ${input.role}, ${input.createdBy})`;
}

export async function updateUser(
  id: number,
  input: { nama: string; role: UserRole; is_active: boolean },
) {
  await ensureUsersTable();
  await db.$executeRaw`
    UPDATE dashboard.app_users
    SET nama = ${input.nama}, role = ${input.role}, is_active = ${input.is_active}
    WHERE id = ${id}`;
}

export async function updateUserPassword(id: number, passwordHash: string) {
  await ensureUsersTable();
  await db.$executeRaw`
    UPDATE dashboard.app_users SET password_hash = ${passwordHash} WHERE id = ${id}`;
}

export async function deleteUser(id: number) {
  await ensureUsersTable();
  await db.$executeRaw`DELETE FROM dashboard.app_users WHERE id = ${id}`;
}

export async function touchLastLogin(id: number) {
  await db.$executeRaw`
    UPDATE dashboard.app_users SET last_login = NOW() WHERE id = ${id}`;
}
