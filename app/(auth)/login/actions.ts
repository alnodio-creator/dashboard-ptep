"use server";

import {
  INITIAL_STATE_LOGIN,
  prevStateLogin,
} from "@/constants/auth-constants";
import { safeEqual, verifyPassword } from "@/lib/auth/password";
import {
  createSessionToken,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/auth/session";
import {
  BUILTIN_ADMIN,
  findUserByUsername,
  touchLastLogin,
} from "@/lib/auth/users";
import { loginSchema } from "@/validations/auth-validations";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const INVALID = "Username atau password salah";

export async function LoginAction(
  prevState: prevStateLogin,
  formData: FormData | null,
): Promise<prevStateLogin> {
  if (!formData) return INITIAL_STATE_LOGIN;

  const validatedFields = loginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });

  if (!validatedFields.success) {
    return {
      status: "error",
      errors: { ...validatedFields.error.flatten().fieldErrors },
    };
  }

  const { username, password } = validatedFields.data;
  let token: string;

  if (
    username.toLowerCase() === BUILTIN_ADMIN.username.toLowerCase() &&
    safeEqual(password, BUILTIN_ADMIN.password)
  ) {
    token = createSessionToken({
      username: BUILTIN_ADMIN.username,
      nama: BUILTIN_ADMIN.nama,
      role: "superadmin",
      builtin: true,
    });
  } else {
    let user;
    try {
      user = await findUserByUsername(username);
    } catch (err) {
      console.error("Login: gagal membaca tabel user", err);
      return {
        status: "error",
        errors: { ...prevState.errors, _form: ["Database user tidak dapat diakses"] },
      };
    }

    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return { status: "error", errors: { ...prevState.errors, _form: [INVALID] } };
    }
    if (!user.is_active) {
      return {
        status: "error",
        errors: { ...prevState.errors, _form: ["Akun dinonaktifkan oleh administrator"] },
      };
    }

    await touchLastLogin(user.id).catch(() => {});
    token = createSessionToken({
      username: user.username,
      nama: user.nama,
      role: user.role,
      builtin: false,
    });
  }

  const store = await cookies();
  store.set(SESSION_COOKIE, token, sessionCookieOptions);
  store.delete("user_profile"); // sisa cookie dari login Supabase lama

  revalidatePath("/", "layout");
  redirect("/admin");
}

export async function LogoutAction() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/login");
}
