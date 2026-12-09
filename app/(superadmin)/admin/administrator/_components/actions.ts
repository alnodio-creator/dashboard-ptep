"use server";

import { requireSuperadmin } from "@/lib/auth/current-user";
import { hashPassword } from "@/lib/auth/password";
import {
  BUILTIN_ADMIN,
  createUser,
  deleteUser,
  updateUser,
  updateUserPassword,
} from "@/lib/auth/users";
import {
  CreateUserSchema,
  ResetPasswordSchema,
  UpdateUserSchema,
} from "@/validations/auth-validations";
import { revalidatePath } from "next/cache";

export type UserActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  errors?: Record<string, string[] | undefined>;
};

const PAGE = "/admin/administrator";

function fail(message: string, errors?: UserActionState["errors"]): UserActionState {
  return { status: "error", message, errors };
}

function isUniqueViolation(err: unknown) {
  return String((err as { message?: string })?.message ?? err).includes("23505") ||
    String((err as { message?: string })?.message ?? err).toLowerCase().includes("unique");
}

export async function createUserAction(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const me = await requireSuperadmin();

  const parsed = CreateUserSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return fail("Periksa kembali isian form", parsed.error.flatten().fieldErrors);
  }
  const data = parsed.data;

  if (data.username.toLowerCase() === BUILTIN_ADMIN.username.toLowerCase()) {
    return fail("Username sudah dipakai akun bawaan", {
      username: ["Username sudah dipakai"],
    });
  }

  try {
    await createUser({
      username: data.username,
      nama: data.nama,
      role: data.role,
      passwordHash: await hashPassword(data.password),
      createdBy: me.username,
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return fail("Username sudah terdaftar", { username: ["Username sudah terdaftar"] });
    }
    console.error(err);
    return fail("Gagal menyimpan user");
  }

  revalidatePath(PAGE);
  return { status: "success", message: `User ${data.username} berhasil didaftarkan` };
}

export async function updateUserAction(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const me = await requireSuperadmin();

  const parsed = UpdateUserSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return fail("Periksa kembali isian form", parsed.error.flatten().fieldErrors);
  }
  const { id, ...data } = parsed.data;
  const username = String(formData.get("username") ?? "");

  if (!me.builtin && username === me.username && (data.role !== "superadmin" || !data.is_active)) {
    return fail("Anda tidak dapat menurunkan role atau menonaktifkan akun sendiri");
  }

  try {
    await updateUser(id, data);
  } catch (err) {
    console.error(err);
    return fail("Gagal memperbarui user");
  }

  revalidatePath(PAGE);
  return { status: "success", message: "User berhasil diperbarui" };
}

export async function resetPasswordAction(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  await requireSuperadmin();

  const parsed = ResetPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return fail("Periksa kembali isian form", parsed.error.flatten().fieldErrors);
  }

  try {
    await updateUserPassword(parsed.data.id, await hashPassword(parsed.data.password));
  } catch (err) {
    console.error(err);
    return fail("Gagal mengganti password");
  }

  return { status: "success", message: "Password berhasil diganti" };
}

export async function deleteUserAction(
  _prev: UserActionState,
  formData: FormData,
): Promise<UserActionState> {
  const me = await requireSuperadmin();
  const id = Number(formData.get("id"));
  const username = String(formData.get("username") ?? "");

  if (!Number.isInteger(id) || id <= 0) return fail("User tidak valid");
  if (!me.builtin && username === me.username) {
    return fail("Anda tidak dapat menghapus akun sendiri");
  }

  try {
    await deleteUser(id);
  } catch (err) {
    console.error(err);
    return fail("Gagal menghapus user");
  }

  revalidatePath(PAGE);
  return { status: "success", message: `User ${username} dihapus` };
}
