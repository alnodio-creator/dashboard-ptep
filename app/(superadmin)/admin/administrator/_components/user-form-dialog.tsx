"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import {
  createUserAction,
  deleteUserAction,
  resetPasswordAction,
  updateUserAction,
  type UserActionState,
} from "./actions";

export type UserRow = {
  id: number;
  username: string;
  nama: string;
  role: "superadmin" | "admin";
  is_active: boolean;
  created_at: string;
  created_by: string | null;
  last_login: string | null;
};

export type DialogMode = "create" | "edit" | "password" | "delete";

const INITIAL: UserActionState = { status: "idle" };

const ACTIONS = {
  create: createUserAction,
  edit: updateUserAction,
  password: resetPasswordAction,
  delete: deleteUserAction,
};

const TITLES: Record<DialogMode, { title: string; desc: string; submit: string }> = {
  create: {
    title: "Tambah User",
    desc: "Daftarkan username baru yang dapat masuk ke dashboard admin.",
    submit: "Simpan",
  },
  edit: { title: "Ubah User", desc: "Ubah nama, role, atau status user.", submit: "Simpan" },
  password: { title: "Ganti Password", desc: "Tetapkan password baru untuk user ini.", submit: "Ganti" },
  delete: { title: "Hapus User", desc: "User ini tidak akan bisa login lagi.", submit: "Hapus" },
};

const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/50 dark:bg-input/30";

function FieldError({ errors }: { errors?: string[] }) {
  if (!errors?.length) return null;
  return <p className="text-xs text-red-500">{errors[0]}</p>;
}

export function UserFormDialog({
  mode,
  user,
  onClose,
}: {
  mode: DialogMode;
  user?: UserRow;
  onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(ACTIONS[mode], INITIAL);
  const t = TITLES[mode];
  const err = state.errors ?? {};

  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message ?? "Berhasil");
      onClose();
    } else if (state.status === "error") {
      toast.error(state.message ?? "Gagal");
    }
  }, [state, onClose]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form action={formAction} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t.title}</DialogTitle>
            <DialogDescription>
              {t.desc}
              {user && (
                <>
                  {" "}
                  User: <span className="font-mono font-semibold">{user.username}</span>
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          {user && <input type="hidden" name="id" value={user.id} />}
          {user && <input type="hidden" name="username" value={user.username} />}

          {mode === "create" && (
            <div className="grid gap-2">
              <Label htmlFor="username">Username</Label>
              <Input id="username" name="username" autoComplete="off" required />
              <FieldError errors={err.username} />
            </div>
          )}

          {(mode === "create" || mode === "edit") && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="nama">Nama Lengkap</Label>
                <Input id="nama" name="nama" defaultValue={user?.nama} required />
                <FieldError errors={err.nama} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="role">Role</Label>
                <select
                  id="role"
                  name="role"
                  defaultValue={user?.role ?? "admin"}
                  className={selectClass}
                >
                  <option value="admin">admin — akses menu admin</option>
                  <option value="superadmin">
                    superadmin — admin + kelola user (Administrator)
                  </option>
                </select>
                <FieldError errors={err.role} />
              </div>
            </>
          )}

          {mode === "edit" && (
            <div className="grid gap-2">
              <Label htmlFor="is_active">Status</Label>
              <select
                id="is_active"
                name="is_active"
                defaultValue={String(user?.is_active ?? true)}
                className={selectClass}
              >
                <option value="true">Aktif</option>
                <option value="false">Nonaktif (tidak bisa login)</option>
              </select>
            </div>
          )}

          {(mode === "create" || mode === "password") && (
            <div className="grid gap-2">
              <Label htmlFor="password">
                {mode === "create" ? "Password" : "Password Baru"}
              </Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
              />
              <FieldError errors={err.password} />
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className={
                mode === "delete"
                  ? "bg-red-500 text-white hover:bg-red-600"
                  : "bg-teal-500 text-white hover:bg-teal-600"
              }
            >
              {isPending ? <Loader2 className="size-4 animate-spin" /> : t.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
