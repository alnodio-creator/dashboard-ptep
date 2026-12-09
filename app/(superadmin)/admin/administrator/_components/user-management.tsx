"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { KeyRound, Pencil, ShieldUser, Trash2, UserPlus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { UserFormDialog, type DialogMode, type UserRow } from "./user-form-dialog";

const formatDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

export default function UserManagement({
  users,
  currentUsername,
  builtinUsername,
  loadError,
}: {
  users: UserRow[];
  currentUsername: string;
  builtinUsername: string;
  loadError: string | null;
}) {
  const [dialog, setDialog] = useState<{ mode: DialogMode; user?: UserRow } | null>(null);
  const [search, setSearch] = useState("");
  const closeDialog = useCallback(() => setDialog(null), []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.username.toLowerCase().includes(q) || u.nama.toLowerCase().includes(q),
    );
  }, [users, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <ShieldUser className="size-6 text-teal-500" /> Administrator
          </h1>
          <p className="text-sm text-muted-foreground">
            Daftarkan username yang dapat masuk ke dashboard admin.
          </p>
        </div>
        <Button
          className="bg-teal-500 text-white hover:bg-teal-600"
          onClick={() => setDialog({ mode: "create" })}
          disabled={!!loadError}
        >
          <UserPlus className="size-4" /> Tambah User
        </Button>
      </div>

      {loadError && (
        <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {loadError}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Daftar User</CardTitle>
            <CardDescription>
              {users.length} user terdaftar · akun bawaan{" "}
              <span className="font-mono">{builtinUsername}</span> selalu dapat masuk
              sebagai superadmin.
            </CardDescription>
          </div>
          <Input
            className="max-w-xs"
            placeholder="Cari username / nama…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Username</TableHead>
                <TableHead>Nama</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Login Terakhir</TableHead>
                <TableHead>Dibuat</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    {users.length === 0
                      ? "Belum ada user. Klik “Tambah User” untuk mendaftarkan."
                      : "Tidak ada user yang cocok."}
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((u) => {
                const isMe = u.username === currentUsername;
                return (
                  <TableRow key={u.id}>
                    <TableCell className="font-mono">
                      {u.username}
                      {isMe && (
                        <span className="ml-2 text-xs text-muted-foreground">(anda)</span>
                      )}
                    </TableCell>
                    <TableCell>{u.nama}</TableCell>
                    <TableCell>
                      <Badge variant={u.role === "superadmin" ? "default" : "secondary"}>
                        {u.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {u.is_active ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                          Aktif
                        </Badge>
                      ) : (
                        <Badge variant="destructive">Nonaktif</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">{formatDate(u.last_login)}</TableCell>
                    <TableCell className="text-sm">
                      {formatDate(u.created_at)}
                      {u.created_by && (
                        <div className="text-xs text-muted-foreground">oleh {u.created_by}</div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Ubah"
                          onClick={() => setDialog({ mode: "edit", user: u })}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Ganti password"
                          onClick={() => setDialog({ mode: "password", user: u })}
                        >
                          <KeyRound className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Hapus"
                          className="text-red-500 hover:text-red-600"
                          disabled={isMe}
                          onClick={() => setDialog({ mode: "delete", user: u })}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {dialog && (
        <UserFormDialog
          key={`${dialog.mode}-${dialog.user?.id ?? "new"}`}
          mode={dialog.mode}
          user={dialog.user}
          onClose={closeDialog}
        />
      )}
    </div>
  );
}
