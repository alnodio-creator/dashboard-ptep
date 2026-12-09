import { requireSuperadmin } from "@/lib/auth/current-user";
import { BUILTIN_ADMIN, listUsers, type AppUser } from "@/lib/auth/users";
import UserManagement from "./_components/user-management";

export const metadata = {
  title: "Administrator",
  description: "Kelola user yang dapat masuk ke dashboard",
};

export default async function AdministratorPage() {
  const me = await requireSuperadmin();

  let users: AppUser[] = [];
  let loadError: string | null = null;
  try {
    users = await listUsers();
  } catch (err) {
    console.error("Gagal memuat daftar user", err);
    loadError =
      "Tabel dashboard.app_users tidak dapat dibaca/dibuat. Periksa koneksi & hak akses database.";
  }

  return (
    <div className="flex-1 w-full h-full p-4 md:p-6 overflow-y-auto">
      <UserManagement
        users={users.map((u) => ({
          ...u,
          created_at: u.created_at.toISOString(),
          last_login: u.last_login ? u.last_login.toISOString() : null,
        }))}
        currentUsername={me.username}
        builtinUsername={BUILTIN_ADMIN.username}
        loadError={loadError}
      />
    </div>
  );
}
