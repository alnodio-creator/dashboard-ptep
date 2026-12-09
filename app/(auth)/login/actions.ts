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
  type SessionPayload,
  type UserRole,
} from "@/lib/auth/session";
import { createClient as createSupabaseClient } from "@/lib/supabase/server";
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

type SessionInput = Omit<SessionPayload, "exp">;
type LoginResult = { session: SessionInput } | { error: string };

/** Login lewat Supabase Auth (email + password). */
async function loginWithSupabase(
  email: string,
  password: string,
): Promise<LoginResult> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  ) {
    return { error: "Supabase belum dikonfigurasi di server" };
  }

  try {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error || !data.user) return { error: INVALID };

    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", data.user.id)
      .maybeSingle();

    const role: UserRole =
      profile?.role === "superadmin" ? "superadmin" : "admin";
    const nama: string =
      profile?.nama ??
      profile?.name ??
      profile?.full_name ??
      data.user.user_metadata?.name ??
      data.user.email ??
      email;

    return {
      session: {
        username: data.user.email ?? email,
        nama,
        role,
        builtin: false,
        supabase: true,
      },
    };
  } catch (err) {
    console.error("Login: gagal menghubungi Supabase", err);
    return { error: "Server autentikasi Supabase tidak dapat diakses" };
  }
}

/** Login lewat tabel dashboard.app_users. */
async function loginWithDatabase(
  username: string,
  password: string,
): Promise<LoginResult> {
  let user;
  try {
    user = await findUserByUsername(username);
  } catch (err) {
    console.error("Login: gagal membaca tabel user", err);
    return { error: "Database user tidak dapat diakses" };
  }

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return { error: INVALID };
  }
  if (!user.is_active) {
    return { error: "Akun dinonaktifkan oleh administrator" };
  }

  await touchLastLogin(user.id).catch(() => {});
  return {
    session: {
      username: user.username,
      nama: user.nama,
      role: user.role,
      builtin: false,
    },
  };
}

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
  let result: LoginResult;

  if (
    username.toLowerCase() === BUILTIN_ADMIN.username.toLowerCase() &&
    safeEqual(password, BUILTIN_ADMIN.password)
  ) {
    result = {
      session: {
        username: BUILTIN_ADMIN.username,
        nama: BUILTIN_ADMIN.nama,
        role: "superadmin",
        builtin: true,
      },
    };
  } else if (username.includes("@")) {
    // Email → Supabase dulu, lalu tabel user lokal sebagai cadangan
    result = await loginWithSupabase(username, password);
    if ("error" in result) {
      const local = await loginWithDatabase(username, password);
      if ("session" in local) result = local;
    }
  } else {
    result = await loginWithDatabase(username, password);
  }

  if ("error" in result) {
    return {
      status: "error",
      errors: { ...prevState.errors, _form: [result.error] },
    };
  }

  let token: string;
  try {
    token = createSessionToken(result.session);
  } catch (err) {
    console.error("Login: gagal membuat token sesi", err);
    return {
      status: "error",
      errors: {
        ...prevState.errors,
        _form: ["AUTH_SECRET belum diset di server (minimal 32 karakter)"],
      },
    };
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
  try {
    const supabase = await createSupabaseClient();
    await supabase.auth.signOut();
  } catch {
    // abaikan: user non-Supabase / Supabase tidak dikonfigurasi
  }
  redirect("/login");
}
