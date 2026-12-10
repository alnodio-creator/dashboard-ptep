"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  Hash,
  IdCard,
  KeyRound,
  Loader2,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { basePath } from "@/constants/menu-sidebar";
import { cn } from "@/lib/utils";

import {
  findToken,
  isTargetReady,
  readMessage,
  type ApiProxyResponse,
  type InjectTarget,
} from "./api-utils";

export type TargetProgress = { success: number; failed: number };

export default function TargetList({
  targets,
  progress,
  disabled,
  onChange,
  onAdd,
  onRemove,
}: {
  targets: InjectTarget[];
  /** Jumlah titik berhasil / gagal per target. */
  progress: Record<string, TargetProgress>;
  disabled?: boolean;
  onChange: (id: string, patch: Partial<InjectTarget>) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
}) {
  const duplicates = new Set(
    targets
      .map((t) => t.noBerkas.trim())
      .filter((b, i, arr) => b && arr.indexOf(b) !== i),
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {targets.map((t, i) => (
          <TargetItem
            key={t.id}
            index={i}
            target={t}
            progress={progress[t.id]}
            duplicate={duplicates.has(t.noBerkas.trim())}
            canRemove={targets.length > 1}
            disabled={disabled}
            onChange={(patch) => onChange(t.id, patch)}
            onRemove={() => onRemove(t.id)}
          />
        ))}
      </div>
      <button
        type="button"
        onClick={onAdd}
        disabled={disabled}
        className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-teal-200 py-3 text-sm font-medium text-teal-700 transition-colors hover:border-teal-400 hover:bg-teal-50 disabled:pointer-events-none disabled:opacity-50 dark:border-teal-900 dark:text-teal-300 dark:hover:bg-teal-950/40"
      >
        <Plus className="size-4" /> Tambah berkas & token
      </button>
    </div>
  );
}

function TargetItem({
  index,
  target: t,
  progress,
  duplicate,
  canRemove,
  disabled,
  onChange,
  onRemove,
}: {
  index: number;
  target: InjectTarget;
  progress?: TargetProgress;
  duplicate: boolean;
  canRemove: boolean;
  disabled?: boolean;
  onChange: (patch: Partial<InjectTarget>) => void;
  onRemove: () => void;
}) {
  const [showBody, setShowBody] = useState(false);
  const ready = isTargetReady(t) && !duplicate;

  async function login(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{16}$/.test(t.nik)) {
      toast.error("NIK harus 16 digit angka");
      return;
    }
    onChange({ loginLoading: true });
    try {
      const res = await fetch(`${basePath}/api/inject-berkas/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nik: t.nik }),
      });
      const json = (await res.json()) as ApiProxyResponse;
      const body = json.body ?? json;
      if (!res.ok || !json.ok) {
        onChange({ loginLoading: false, loginBody: body });
        toast.error(`Login gagal (Berkas #${index + 1})`, {
          description: json.message ?? readMessage(json.body),
        });
        return;
      }
      const found = findToken(json.body);
      if (found) {
        onChange({ loginLoading: false, loginBody: body, token: found });
        toast.success(`Token Berkas #${index + 1} didapatkan`);
      } else {
        onChange({ loginLoading: false, loginBody: body });
        setShowBody(true);
        toast.warning("Login berhasil, tetapi token tidak ditemukan", {
          description: "Cek respons login dan isi token secara manual.",
        });
      }
    } catch {
      onChange({ loginLoading: false });
      toast.error("Tidak dapat menghubungi server");
    }
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border p-3.5 transition-colors",
        ready
          ? "border-teal-200 bg-teal-50/40 dark:border-teal-900 dark:bg-teal-950/20"
          : "bg-muted/20",
      )}
    >
      <div className="flex items-center gap-2">
        <span className="flex size-7 items-center justify-center rounded-lg bg-teal-100 text-xs font-bold text-teal-700 dark:bg-teal-950 dark:text-teal-300">
          {index + 1}
        </span>
        <span className="truncate text-sm font-semibold">
          {t.noBerkas.trim() || `Berkas #${index + 1}`}
        </span>
        {ready ? (
          <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <CheckCircle2 /> Siap
          </Badge>
        ) : (
          <Badge variant="outline" className="text-muted-foreground">
            <CircleDashed /> {duplicate ? "Berkas duplikat" : "Belum lengkap"}
          </Badge>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto text-muted-foreground hover:text-destructive"
          title="Hapus berkas ini"
          disabled={!canRemove || disabled}
          onClick={onRemove}
        >
          <Trash2 />
        </Button>
      </div>

      {progress && (progress.success || progress.failed) ? (
        <div className="flex gap-2 text-xs">
          <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-3.5" /> {progress.success} berhasil
          </span>
          {progress.failed ? (
            <span className="flex items-center gap-1 text-orange-600">
              <XCircle className="size-3.5" /> {progress.failed} gagal
            </span>
          ) : null}
        </div>
      ) : null}

      <label className="flex flex-col gap-1.5">
        <span className="flex items-center gap-1.5 text-xs font-medium">
          <Hash className="size-3.5 text-teal-600" /> Nomor Berkas
        </span>
        <Input
          placeholder="contoh: 01/2026/0187"
          value={t.noBerkas}
          disabled={disabled}
          onChange={(e) => onChange({ noBerkas: e.target.value })}
          className={cn("font-mono", duplicate && "border-destructive")}
        />
        {duplicate ? (
          <span className="text-xs text-destructive">
            Nomor berkas ini sudah dipakai di target lain.
          </span>
        ) : null}
      </label>

      <form onSubmit={login} className="flex flex-col gap-1.5">
        <span className="flex items-center gap-1.5 text-xs font-medium">
          <IdCard className="size-3.5 text-teal-600" /> NIK
        </span>
        <div className="flex gap-2">
          <Input
            inputMode="numeric"
            maxLength={16}
            placeholder="16 digit NIK"
            value={t.nik}
            disabled={disabled}
            onChange={(e) => onChange({ nik: e.target.value.replace(/\D/g, "") })}
          />
          <Button
            type="submit"
            disabled={disabled || t.loginLoading || t.nik.length !== 16}
            className="bg-teal-600 text-white hover:bg-teal-700"
          >
            {t.loginLoading ? <Loader2 className="animate-spin" /> : <KeyRound />}
            Ambil Token
          </Button>
        </div>
      </form>

      <label className="flex flex-col gap-1.5">
        <span className="flex items-center gap-1.5 text-xs font-medium">
          <KeyRound className="size-3.5 text-teal-600" /> Token
        </span>
        <Input
          placeholder="Otomatis terisi setelah login, atau tempel manual"
          value={t.token}
          disabled={disabled}
          onChange={(e) => onChange({ token: e.target.value.trim() })}
          className="font-mono text-xs"
        />
      </label>

      {t.loginBody !== undefined ? (
        <div>
          <button
            type="button"
            onClick={() => setShowBody((v) => !v)}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            {showBody ? (
              <ChevronDown className="size-3.5" />
            ) : (
              <ChevronRight className="size-3.5" />
            )}
            Respons login
          </button>
          {showBody ? (
            <pre className="mt-1 max-h-48 overflow-auto rounded-md bg-muted p-2 text-[11px]">
              {typeof t.loginBody === "string"
                ? t.loginBody
                : JSON.stringify(t.loginBody, null, 2)}
            </pre>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
