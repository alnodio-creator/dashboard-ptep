"use client";

import { Fragment, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { readSheet } from "read-excel-file/browser";
// CSS MapLibre diimpor di sini karena tidak ikut termuat dari komponen yang di-load dinamis
import "maplibre-gl/dist/maplibre-gl.css";
import { toast } from "sonner";
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  DatabaseZap,
  Download,
  Eye,
  FileSpreadsheet,
  FolderOpen,
  Globe,
  Hash,
  IdCard,
  KeyRound,
  Landmark,
  Loader2,
  MapPin,
  MapPinned,
  Play,
  RotateCcw,
  Rows3,
  Send,
  Sprout,
  Square,
  TriangleAlert,
  Upload,
  XCircle,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { basePath } from "@/constants/menu-sidebar";
import { cn } from "@/lib/utils";
import {
  TM3_ZONES,
  UTM_ZONES,
  type Projection,
} from "@/lib/inject-berkas/coordinate";
import { EDITABLE_COLUMNS } from "@/lib/inject-berkas/columns";
import { sheetToRows, type HeaderAnalysis } from "@/lib/inject-berkas/headers";
import {
  mapRow,
  type CellValue,
  type ExcelRow,
  type InjectSettings,
  type MappedRow,
} from "@/lib/inject-berkas/mapping";

import type { MapPoint } from "./sample-map";
import EditableCell from "./editable-cell";
import HeaderCheck from "./header-check";

const SampleMap = dynamic(() => import("./sample-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] items-center justify-center rounded-lg border text-sm text-muted-foreground">
      <Loader2 className="mr-2 size-4 animate-spin" /> Memuat peta…
    </div>
  ),
});

type SendResult = {
  state: "sending" | "success" | "failed";
  status?: number;
  message?: string;
  body?: unknown;
};

type ApiProxyResponse = {
  ok?: boolean;
  status?: number;
  body?: unknown;
  message?: string;
};

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

/** Cari nilai token di respons login (bentuk respons belum pasti). */
function findToken(body: unknown, depth = 0): string | null {
  if (!body || typeof body !== "object" || depth > 4) return null;
  const entries = Object.entries(body as Record<string, unknown>);
  for (const [key, value] of entries) {
    if (/token/i.test(key) && typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  for (const [, value] of entries) {
    const found = findToken(value, depth + 1);
    if (found) return found;
  }
  return null;
}

/** Ambil pesan yang bisa dibaca dari respons API. */
function readMessage(body: unknown): string {
  if (typeof body === "string") return body.slice(0, 300);
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    for (const k of ["message", "msg", "pesan", "error", "keterangan"]) {
      if (typeof b[k] === "string") return b[k] as string;
    }
    return JSON.stringify(body).slice(0, 300);
  }
  return "";
}

/** Respons 2xx yang isinya menyatakan gagal (status: false, success: false). */
function bodySaysFailed(body: unknown) {
  if (!body || typeof body !== "object") return false;
  const b = body as Record<string, unknown>;
  return b.status === false || b.success === false || b.error === true;
}

function projectionKey(p: Projection) {
  if (p.kind === "latlon") return "latlon";
  if (p.kind === "tm3") return `tm3:${p.zone}`;
  return `utm:${p.zone}:${p.south ? "S" : "N"}`;
}

function parseProjectionKey(key: string): Projection {
  const [kind, zone, hemi] = key.split(":");
  if (kind === "tm3") return { kind: "tm3", zone };
  if (kind === "utm")
    return { kind: "utm", zone: Number(zone), south: hemi === "S" };
  return { kind: "latlon" };
}

export default function InjectBerkas() {
  // --- Langkah 1: token ---
  const [nik, setNik] = useState("");
  const [token, setToken] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginBody, setLoginBody] = useState<unknown>(null);
  const [showLoginBody, setShowLoginBody] = useState(false);

  // --- Langkah 2: berkas & pengaturan ---
  const [settings, setSettings] = useState<InjectSettings>({
    noBerkas: "",
    provinsi: "",
    kotaKab: "",
    jarak: "5",
    namaResponden: "Uji Coba Format",
    alamatResponden: "Istana Negara, Jalan Veteran",
    notelpResponden: "089999999999",
    projection: { kind: "tm3", zone: "50.2" },
  });

  // --- Langkah 3: excel ---
  const [fileName, setFileName] = useState<string | null>(null);
  const [rawRows, setRawRows] = useState<{ excelRow: number; row: ExcelRow }[]>(
    [],
  );
  const [sheet, setSheet] = useState<CellValue[][] | null>(null);
  const [aliases, setAliases] = useState<Record<number, string>>({});
  const [headerAnalysis, setHeaderAnalysis] = useState<HeaderAnalysis | null>(
    null,
  );
  const [parsing, setParsing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // --- Langkah 4: inject ---
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [results, setResults] = useState<Record<number, SendResult>>({});
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [expanded, setExpanded] = useState<number | null>(null);
  const [activeRow, setActiveRow] = useState<number | null>(null);
  const [fileVersion, setFileVersion] = useState(0);
  const stopRef = useRef(false);

  const mapped = useMemo<MappedRow[]>(
    () => rawRows.map(({ excelRow, row }) => mapRow(excelRow, row, settings)),
    [rawRows, settings],
  );

  const stats = useMemo(() => {
    const valid = mapped.filter((m) => m.payload);
    return {
      total: mapped.length,
      valid: valid.length,
      invalid: mapped.length - valid.length,
      pertanian: mapped.filter((m) => m.jenis === "pertanian").length,
      nonpertanian: mapped.filter((m) => m.jenis === "nonpertanian").length,
      success: Object.values(results).filter((r) => r.state === "success")
        .length,
      failed: Object.values(results).filter((r) => r.state === "failed").length,
    };
  }, [mapped, results]);

  /** Saran isian per kolom teks: nilai unik yang ada di file. */
  const suggestions = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const col of EDITABLE_COLUMNS) {
      if (col.type !== "text") continue;
      const set = new Set<string>();
      for (const { row } of rawRows) {
        const v = row[col.key];
        if (typeof v === "string" && v.trim()) set.add(v.trim());
      }
      out[col.key] = [...set].sort().slice(0, 50);
    }
    return out;
  }, [rawRows]);

  const mapPoints = useMemo<MapPoint[]>(
    () =>
      mapped
        .filter((m) => m.lat !== null && m.lon !== null)
        .map((m) => {
          const r = results[m.excelRow]?.state;
          return {
            excelRow: m.excelRow,
            lat: m.lat as number,
            lon: m.lon as number,
            label: m.nomorSampel,
            jenis: m.jenis,
            alamat: m.alamat,
            state: !m.payload
              ? "invalid"
              : r === "success"
                ? "success"
                : r === "failed"
                  ? "failed"
                  : "ready",
          };
        }),
    [mapped, results],
  );

  const selectable = mapped.filter((m) => m.payload);
  const selectedCount = selectable.filter((m) =>
    selected.has(m.excelRow),
  ).length;
  const allSelected =
    selectable.length > 0 && selectedCount === selectable.length;

  const updateSetting = <K extends keyof InjectSettings>(
    key: K,
    value: InjectSettings[K],
  ) => setSettings((s) => ({ ...s, [key]: value }));

  /** Simpan hasil edit sel; status & payload baris dihitung ulang otomatis. */
  function updateCell(excelRow: number, key: string, value: CellValue) {
    const target = rawRows.find((r) => r.excelRow === excelRow);
    if (!target) return;
    const nextRow = { ...target.row, [key]: value };
    const before = mapRow(excelRow, target.row, settings);
    const after = mapRow(excelRow, nextRow, settings);

    setRawRows((rows) =>
      rows.map((r) => (r.excelRow === excelRow ? { ...r, row: nextRow } : r)),
    );
    // Data berubah → hasil kirim sebelumnya tidak berlaku lagi
    setResults((res) => {
      if (!(excelRow in res)) return res;
      const next = { ...res };
      delete next[excelRow];
      return next;
    });
    // Baris yang baru menjadi siap langsung dicentang
    if (!before.payload && after.payload) {
      setSelected((prev) => new Set(prev).add(excelRow));
    }
  }

  function focusRow(excelRow: number) {
    setActiveRow(excelRow);
    document
      .getElementById(`inject-row-${excelRow}`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  /* ---------------------------- Login NIK ---------------------------- */
  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{16}$/.test(nik.trim())) {
      toast.error("NIK harus 16 digit angka");
      return;
    }
    setLoginLoading(true);
    try {
      const res = await fetch(`${basePath}/api/inject-berkas/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nik: nik.trim() }),
      });
      const json = (await res.json()) as ApiProxyResponse;
      setLoginBody(json.body ?? json);
      if (!res.ok || !json.ok) {
        toast.error("Login gagal", {
          description: json.message ?? readMessage(json.body),
        });
        return;
      }
      const found = findToken(json.body);
      if (found) {
        setToken(found);
        toast.success("Token berhasil didapatkan");
      } else {
        setShowLoginBody(true);
        toast.warning("Login berhasil, tetapi token tidak ditemukan", {
          description: "Cek respons di bawah dan isi token secara manual.",
        });
      }
    } catch {
      toast.error("Tidak dapat menghubungi server");
    } finally {
      setLoginLoading(false);
    }
  }

  /* ---------------------------- Upload Excel ---------------------------- */
  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) {
      toast.error("Format file harus .xlsx");
      return;
    }
    setParsing(true);
    try {
      const data = (await readSheet(file)) as CellValue[][];
      const { rows, analysis } = loadSheet(data, {});
      setFileName(file.name);
      const blocking = analysis.issues.filter(
        (i) =>
          (i.kind === "missing" || i.kind === "similar") && i.template.required,
      );
      if (blocking.length) {
        toast.error("Judul kolom Excel tidak sesuai template", {
          description: `${blocking.length} kolom wajib bermasalah. Lihat panel Pemeriksaan Kolom Excel.`,
        });
      } else {
        toast.success(`${rows.length} baris dibaca dari ${file.name}`);
      }
    } catch (err) {
      console.error(err);
      toast.error("Gagal membaca file Excel");
    } finally {
      setParsing(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  /** Baca ulang sheet dengan pemetaan kolom tertentu; hasil edit sel di-reset. */
  function loadSheet(data: CellValue[][], nextAliases: Record<number, string>) {
    const result = sheetToRows(data, nextAliases);
    setSheet(data);
    setAliases(nextAliases);
    setHeaderAnalysis(result.analysis);
    setRawRows(result.rows);
    setResults({});
    setExpanded(null);
    setActiveRow(null);
    setFileVersion((v) => v + 1);
    setSelected(
      new Set(
        result.rows
          .map(({ excelRow, row }) => mapRow(excelRow, row, settings))
          .filter((m) => m.payload)
          .map((m) => m.excelRow),
      ),
    );
    return result;
  }

  function applyAliases(extra: Record<number, string>) {
    if (!sheet) return;
    loadSheet(sheet, { ...aliases, ...extra });
    toast.info("Pemetaan kolom diterapkan", {
      description: "Data dibaca ulang dari file; hasil edit sel sebelumnya di-reset.",
    });
  }

  function applyAllSuggestions() {
    if (!headerAnalysis) return;
    const extra: Record<number, string> = {};
    for (const i of headerAnalysis.issues) {
      if (i.kind === "similar") extra[i.column] = i.template.key;
    }
    applyAliases(extra);
  }

  function toggleRow(excelRow: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(excelRow)) next.delete(excelRow);
      else next.add(excelRow);
      return next;
    });
  }

  function toggleAll() {
    setSelected(
      allSelected ? new Set() : new Set(selectable.map((m) => m.excelRow)),
    );
  }

  function selectFailed() {
    setSelected(
      new Set(
        Object.entries(results)
          .filter(([, r]) => r.state === "failed")
          .map(([k]) => Number(k)),
      ),
    );
  }

  /* ---------------------------- Inject ---------------------------- */
  async function sendOne(row: MappedRow): Promise<SendResult> {
    try {
      const res = await fetch(`${basePath}/api/inject-berkas/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, jenis: row.jenis, payload: row.payload }),
      });
      const json = (await res.json()) as ApiProxyResponse;
      const ok = res.ok && json.ok && !bodySaysFailed(json.body);
      return {
        state: ok ? "success" : "failed",
        status: json.status ?? res.status,
        message: json.message ?? readMessage(json.body),
        body: json.body,
      };
    } catch {
      return { state: "failed", message: "Tidak dapat menghubungi server" };
    }
  }

  async function handleInject() {
    if (!token.trim()) {
      toast.error("Token belum ada. Login dengan NIK terlebih dahulu.");
      return;
    }
    if (!settings.noBerkas.trim()) {
      toast.error("Nomor berkas belum diisi");
      return;
    }
    if (!settings.provinsi.trim() || !settings.kotaKab.trim()) {
      toast.error("Provinsi dan Kota/Kabupaten wajib diisi");
      return;
    }
    const queue = mapped.filter((m) => m.payload && selected.has(m.excelRow));
    if (!queue.length) {
      toast.error("Tidak ada baris valid yang dipilih");
      return;
    }

    stopRef.current = false;
    setRunning(true);
    setProgress({ done: 0, total: queue.length });

    let ok = 0;
    let fail = 0;
    for (const [i, row] of queue.entries()) {
      if (stopRef.current) break;
      setResults((r) => ({ ...r, [row.excelRow]: { state: "sending" } }));
      const result = await sendOne(row);
      if (result.state === "success") ok++;
      else fail++;
      setResults((r) => ({ ...r, [row.excelRow]: result }));
      setProgress({ done: i + 1, total: queue.length });
    }

    setRunning(false);
    const msg = `${ok} berhasil, ${fail} gagal`;
    if (stopRef.current) toast.info(`Inject dihentikan: ${msg}`);
    else if (fail) toast.warning(`Inject selesai: ${msg}`);
    else toast.success(`Inject selesai: ${msg}`);
  }

  function downloadLog() {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      [
        "Baris Excel",
        "Nomor Sampel",
        "Jenis",
        "Alamat",
        "Koordinat",
        "Status",
        "HTTP",
        "Pesan",
      ]
        .map(esc)
        .join(","),
      ...mapped.map((m) => {
        const r = results[m.excelRow];
        const status = m.payload
          ? (r?.state ?? "belum dikirim")
          : `tidak valid: ${m.errors.join("; ")}`;
        return [
          m.excelRow,
          m.nomorSampel,
          m.jenis ?? "-",
          m.alamat,
          m.koordinat ?? "",
          status,
          r?.status ?? "",
          r?.message ?? "",
        ]
          .map(esc)
          .join(",");
      }),
    ];
    const blob = new Blob([`﻿${lines.join("\n")}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `log-inject-${settings.noBerkas.replace(/[^\w-]+/g, "_") || "berkas"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const pct = progress.total
    ? Math.round((progress.done / progress.total) * 100)
    : 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-teal-600 via-emerald-600 to-sky-600 p-5 text-white shadow-sm">
        <DatabaseZap className="pointer-events-none absolute -right-4 -top-4 size-36 opacity-10" />
        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
            <DatabaseZap className="size-6" />
          </span>
          <div>
            <h1 className="text-xl font-semibold">
              Inject Data Titik Sampel ke Berkas
            </h1>
            <p className="text-sm text-white/85">
              Login dengan NIK untuk mendapatkan token, isi nomor berkas, unggah
              Excel titik sampel, lalu kirim ke API survey pertanian / non
              pertanian.
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          {[
            { icon: KeyRound, label: "Token", done: !!token },
            {
              icon: FolderOpen,
              label: "Berkas",
              done: !!(settings.noBerkas && settings.provinsi && settings.kotaKab),
            },
            { icon: FileSpreadsheet, label: "Excel", done: rawRows.length > 0 },
            {
              icon: Send,
              label: `Inject ${stats.success}/${stats.valid}`,
              done: stats.valid > 0 && stats.success === stats.valid,
            },
          ].map((s) => (
            <span
              key={s.label}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-2.5 py-1 ring-1",
                s.done
                  ? "bg-white text-emerald-700 ring-white"
                  : "bg-white/10 text-white ring-white/30",
              )}
            >
              {s.done ? (
                <CheckCircle2 className="size-3.5" />
              ) : (
                <s.icon className="size-3.5" />
              )}
              {s.label}
            </span>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 1. Token */}
        <Card className={ACCENT.teal.card}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <StepIcon n={1} icon={KeyRound} accent="teal" done={!!token} /> Login NIK Role Pemeta
            </CardTitle>
            <CardDescription>
              Token dipakai sebagai header <code>token</code> saat inject.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <form onSubmit={handleLogin} className="flex flex-col gap-1.5">
              <Label htmlFor="nik">
                <IdCard className="size-4 text-teal-600" /> NIK
              </Label>
              <div className="flex gap-2">
                <Input
                  id="nik"
                  inputMode="numeric"
                  maxLength={16}
                  placeholder="16 digit NIK"
                  value={nik}
                  onChange={(e) => setNik(e.target.value.replace(/\D/g, ""))}
                />
                <Button
                  type="submit"
                  disabled={loginLoading || nik.length !== 16}
                  className="bg-teal-600 text-white hover:bg-teal-700"
                >
                  {loginLoading ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <KeyRound />
                  )}
                  Ambil Token
                </Button>
              </div>
            </form>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="token">
                <KeyRound className="size-4 text-teal-600" /> Token
              </Label>
              <Input
                id="token"
                placeholder="Otomatis terisi setelah login, atau tempel manual"
                value={token}
                onChange={(e) => setToken(e.target.value.trim())}
                className="font-mono text-xs"
              />
              {token ? (
                <span className="flex items-center gap-1 text-xs text-emerald-600">
                  <CheckCircle2 className="size-3.5" /> Token siap dipakai
                </span>
              ) : null}
            </div>

            {loginBody !== null ? (
              <div>
                <button
                  type="button"
                  onClick={() => setShowLoginBody((v) => !v)}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  {showLoginBody ? (
                    <ChevronDown className="size-3.5" />
                  ) : (
                    <ChevronRight className="size-3.5" />
                  )}
                  Respons login
                </button>
                {showLoginBody ? <JsonBlock value={loginBody} /> : null}
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* 2. Berkas */}
        <Card className={ACCENT.sky.card}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <StepIcon
                n={2}
                icon={FolderOpen}
                accent="sky"
                done={
                  !!(settings.noBerkas && settings.provinsi && settings.kotaKab)
                }
              />
              Berkas & Wilayah
            </CardTitle>
            <CardDescription>
              Berkas tujuan inject dan wilayah titik sampel.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Field label="Nomor Berkas" icon={Hash} className="sm:col-span-2">
              <Input
                placeholder="contoh: 01/2026/0187"
                value={settings.noBerkas}
                onChange={(e) => updateSetting("noBerkas", e.target.value)}
                className="font-mono"
              />
            </Field>
            <Field label="Provinsi" icon={Landmark}>
              <Input
                placeholder="contoh: Sulawesi Barat"
                value={settings.provinsi}
                onChange={(e) => updateSetting("provinsi", e.target.value)}
              />
            </Field>
            <Field label="Kota / Kabupaten" icon={Building2}>
              <Input
                placeholder="contoh: Mamuju Tengah"
                value={settings.kotaKab}
                onChange={(e) => updateSetting("kotaKab", e.target.value)}
              />
            </Field>
            <Field
              label="Sistem koordinat X/Y di Excel"
              icon={Globe}
              className="sm:col-span-2"
            >
              <select
                className={selectClass}
                value={projectionKey(settings.projection)}
                onChange={(e) =>
                  updateSetting(
                    "projection",
                    parseProjectionKey(e.target.value),
                  )
                }
              >
                <option value="latlon">
                  Lat/Long (derajat) — X = bujur, Y = lintang
                </option>
                <optgroup label="TM-3">
                  {TM3_ZONES.map((z) => (
                    <option key={z} value={`tm3:${z}`}>
                      TM-3 zona {z}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="UTM Selatan">
                  {UTM_ZONES.map((z) => (
                    <option key={`S${z}`} value={`utm:${z}:S`}>
                      UTM {z}S
                    </option>
                  ))}
                </optgroup>
                <optgroup label="UTM Utara">
                  {UTM_ZONES.map((z) => (
                    <option key={`N${z}`} value={`utm:${z}:N`}>
                      UTM {z}N
                    </option>
                  ))}
                </optgroup>
              </select>
              <span className="text-xs text-muted-foreground">
                Nilai yang sudah berupa derajat dipakai apa adanya. Cek hasil
                konversi lewat ikon peta di tabel.
              </span>
            </Field>

            <details className="sm:col-span-2 rounded-lg border p-3 text-sm">
              <summary className="cursor-pointer text-muted-foreground">
                Data responden & lainnya (default)
              </summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Nama responden">
                  <Input
                    value={settings.namaResponden}
                    onChange={(e) =>
                      updateSetting("namaResponden", e.target.value)
                    }
                  />
                </Field>
                <Field label="No. telp responden">
                  <Input
                    value={settings.notelpResponden}
                    onChange={(e) =>
                      updateSetting("notelpResponden", e.target.value)
                    }
                  />
                </Field>
                <Field label="Alamat responden" className="sm:col-span-2">
                  <Input
                    value={settings.alamatResponden}
                    onChange={(e) =>
                      updateSetting("alamatResponden", e.target.value)
                    }
                  />
                </Field>
                <Field label="Jarak">
                  <Input
                    value={settings.jarak}
                    onChange={(e) => updateSetting("jarak", e.target.value)}
                  />
                </Field>
              </div>
            </details>
          </CardContent>
        </Card>
      </div>

      {/* 3. Upload */}
      <Card className={ACCENT.emerald.card}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <StepIcon
              n={3}
              icon={FileSpreadsheet}
              accent="emerald"
              done={rawRows.length > 0}
            /> Upload Excel Titik
            Sampel
          </CardTitle>
          <CardDescription>
            File .xlsx dengan kolom seperti format sampel (X, Y, Zoning/
            Peruntukan, Tanggal Penawaran/ Transaksi, Luas tanah, dst). Zoning 1
            = non pertanian, 2 = pertanian.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInput.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ")
                fileInput.current?.click();
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFile(e.dataTransfer.files[0]);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors",
              dragOver
                ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40"
                : fileName
                  ? "border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/20"
                  : "border-emerald-200 hover:border-emerald-400 hover:bg-emerald-50/60 dark:border-emerald-900 dark:hover:bg-emerald-950/30",
            )}
          >
            {parsing ? (
              <Loader2 className="size-8 animate-spin text-muted-foreground" />
            ) : fileName ? (
              <FileSpreadsheet className="size-8 text-emerald-600" />
            ) : (
              <span className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                <Upload className="size-6" />
              </span>
            )}
            <div className="text-sm">
              {fileName ? (
                <>
                  <span className="font-medium">{fileName}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    — klik untuk ganti file
                  </span>
                </>
              ) : (
                <>
                  <span className="font-medium">
                    Klik atau seret file Excel ke sini
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Hanya .xlsx
                  </span>
                </>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </div>

          {mapped.length ? (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              <Stat label="Total baris" value={stats.total} icon={Rows3} accent="slate" />
              <Stat label="Pertanian" value={stats.pertanian} icon={Sprout} accent="green" />
              <Stat
                label="Non pertanian"
                value={stats.nonpertanian}
                icon={Building2}
                accent="blue"
              />
              <Stat label="Siap" value={stats.valid} icon={CheckCircle2} accent="emerald" />
              <Stat
                label="Tidak siap"
                value={stats.invalid}
                icon={TriangleAlert}
                accent={stats.invalid ? "red" : "slate"}
              />
            </div>
          ) : null}

          {headerAnalysis ? (
            <div className="mt-4">
              <HeaderCheck
                analysis={headerAnalysis}
                onApply={(column, key) => applyAliases({ [column]: key })}
                onApplyAll={applyAllSuggestions}
              />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* 4. Preview & inject */}
      {mapped.length ? (
        <Card className={ACCENT.violet.card}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <StepIcon
                n={4}
                icon={Send}
                accent="violet"
                done={stats.success > 0 && stats.failed === 0}
              />
              Pratinjau & Inject
            </CardTitle>
            <CardDescription>
              Klik titik di peta untuk menuju barisnya. Sel tabel bisa diedit
              langsung (Enter / keluar dari sel untuk menyimpan); kolom bertanda
              merah perlu diperbaiki. Geser tabel ke kanan untuk kolom lainnya.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {running ? (
                <Button
                  variant="destructive"
                  onClick={() => (stopRef.current = true)}
                >
                  <Square /> Hentikan
                </Button>
              ) : (
                <Button
                  onClick={handleInject}
                  disabled={!selectedCount}
                  className="bg-violet-600 text-white hover:bg-violet-700"
                >
                  <Play /> Inject {selectedCount} data
                </Button>
              )}
              {stats.failed > 0 && !running ? (
                <Button variant="outline" onClick={selectFailed}>
                  <RotateCcw /> Pilih yang gagal ({stats.failed})
                </Button>
              ) : null}
              <Button
                variant="outline"
                onClick={downloadLog}
                disabled={running}
              >
                <Download /> Unduh log CSV
              </Button>
              <div className="ml-auto flex gap-2 text-sm">
                <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <CheckCircle2 /> Berhasil {stats.success}
                </Badge>
                <Badge className="bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300">
                  <XCircle /> Gagal {stats.failed}
                </Badge>
              </div>
            </div>

            {progress.total ? (
              <div className="flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-500 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {progress.done}/{progress.total} ({pct}%)
                </span>
              </div>
            ) : null}

            <p className="flex items-center gap-1.5 text-sm font-medium">
              <MapPinned className="size-4 text-violet-600" /> Sebaran titik sampel
            </p>
            <SampleMap
              points={mapPoints}
              activeRow={activeRow}
              fitKey={`${fileVersion}|${projectionKey(settings.projection)}`}
              onSelect={focusRow}
            />

            <div className="overflow-hidden rounded-lg border">
              <Table className="w-max min-w-full border-separate border-spacing-0 [&_td]:border-b [&_th]:border-b">
                <TableHeader className="bg-muted/60">
                  <TableRow className="hover:bg-transparent">
                    <TableHead
                      className={cn(STICKY, "left-0 w-10 min-w-10 bg-muted")}
                    >
                      <input
                        type="checkbox"
                        aria-label="Pilih semua baris siap"
                        checked={allSelected}
                        onChange={toggleAll}
                        disabled={running}
                      />
                    </TableHead>
                    <TableHead
                      className={cn(STICKY, "left-10 w-14 min-w-14 bg-muted")}
                    >
                      Baris
                    </TableHead>
                    <TableHead
                      className={cn(
                        STICKY,
                        "left-24 w-48 min-w-48 border-r bg-muted shadow-[4px_0_6px_-4px_rgba(0,0,0,0.15)]",
                      )}
                    >
                      Status
                    </TableHead>
                    <TableHead style={{ minWidth: 220 }}>
                      Koordinat (lat, long)
                    </TableHead>
                    {EDITABLE_COLUMNS.map((c) => (
                      <TableHead
                        key={c.key}
                        style={{ minWidth: c.width }}
                        title={c.label}
                      >
                        {c.label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mapped.map((m) => {
                    const r = results[m.excelRow];
                    const isOpen = expanded === m.excelRow;
                    const isActive = activeRow === m.excelRow;
                    const raw =
                      rawRows.find((x) => x.excelRow === m.excelRow)?.row ?? {};
                    const rowBg = isActive
                      ? "bg-amber-50 dark:bg-amber-950"
                      : !m.payload
                        ? "bg-red-50 dark:bg-red-950"
                        : "bg-background";
                    return (
                      <Fragment key={m.excelRow}>
                        <TableRow
                          id={`inject-row-${m.excelRow}`}
                          className={cn(
                            "scroll-mt-20 hover:bg-transparent",
                            rowBg,
                          )}
                        >
                          <TableCell className={cn(STICKY, "left-0", rowBg)}>
                            <input
                              type="checkbox"
                              aria-label={`Pilih baris ${m.excelRow}`}
                              checked={selected.has(m.excelRow)}
                              disabled={!m.payload || running}
                              onChange={() => toggleRow(m.excelRow)}
                            />
                          </TableCell>
                          <TableCell
                            className={cn(
                              STICKY,
                              "left-10 tabular-nums text-muted-foreground",
                              rowBg,
                            )}
                          >
                            {m.excelRow}
                          </TableCell>
                          <TableCell
                            className={cn(
                              STICKY,
                              "left-24 border-r shadow-[4px_0_6px_-4px_rgba(0,0,0,0.15)]",
                              rowBg,
                            )}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <RowStatus mapped={m} result={r} />
                              <div className="flex shrink-0">
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  title="Lihat di peta"
                                  disabled={m.lat === null}
                                  onClick={() => setActiveRow(m.excelRow)}
                                >
                                  <MapPin />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  title="Detail payload & respons"
                                  onClick={() =>
                                    setExpanded(isOpen ? null : m.excelRow)
                                  }
                                >
                                  <Eye />
                                </Button>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {m.lat !== null && m.lon !== null ? (
                              <a
                                href={`https://www.google.com/maps?q=${m.lat},${m.lon}`}
                                target="_blank"
                                rel="noreferrer"
                                className="hover:underline"
                                title="Buka di Google Maps"
                              >
                                {m.lat.toFixed(6)}, {m.lon.toFixed(6)}
                              </a>
                            ) : (
                              <span className="text-destructive">-</span>
                            )}
                          </TableCell>
                          {EDITABLE_COLUMNS.map((c) => (
                            <TableCell key={c.key} className="p-1">
                              <EditableCell
                                column={c}
                                value={raw[c.key]}
                                invalid={m.errorFields.includes(c.key)}
                                disabled={running}
                                suggestions={suggestions[c.key]}
                                onCommit={(v) =>
                                  updateCell(m.excelRow, c.key, v)
                                }
                              />
                            </TableCell>
                          ))}
                        </TableRow>
                        {isOpen ? (
                          <TableRow className="hover:bg-transparent">
                            <TableCell
                              colSpan={EDITABLE_COLUMNS.length + 4}
                              className="bg-muted/30 p-0 whitespace-normal"
                            >
                              <div className="sticky left-0 grid w-[max(18rem,calc(100vw-22rem))] gap-3 p-3 lg:grid-cols-2">
                                <div>
                                  <p className="mb-1 text-xs font-medium">
                                    {m.payload
                                      ? "Payload yang dikirim"
                                      : "Kesalahan data"}
                                  </p>
                                  {m.payload ? (
                                    <JsonBlock value={m.payload} />
                                  ) : (
                                    <ul className="list-disc pl-5 text-xs text-destructive">
                                      {m.errors.map((err) => (
                                        <li key={err}>{err}</li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                                {r && r.state !== "sending" ? (
                                  <div>
                                    <p className="mb-1 text-xs font-medium">
                                      Respons API (HTTP {r.status ?? "-"})
                                    </p>
                                    <JsonBlock value={r.body ?? r.message} />
                                  </div>
                                ) : null}
                              </div>
                            </TableCell>
                          </TableRow>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

/* ---------------------------- Komponen kecil ---------------------------- */

const STICKY = "sticky z-10";

const ACCENT = {
  teal: {
    card: "border-t-4 border-t-teal-500",
    tile: "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
  },
  sky: {
    card: "border-t-4 border-t-sky-500",
    tile: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  },
  emerald: {
    card: "border-t-4 border-t-emerald-500",
    tile: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  },
  violet: {
    card: "border-t-4 border-t-violet-500",
    tile: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  },
} as const;

function StepIcon({
  n,
  icon: Icon,
  accent,
  done,
}: {
  n: number;
  icon: LucideIcon;
  accent: keyof typeof ACCENT;
  done?: boolean;
}) {
  return (
    <span className="relative flex shrink-0">
      <span
        className={cn(
          "flex size-9 items-center justify-center rounded-xl",
          ACCENT[accent].tile,
        )}
      >
        <Icon className="size-5" />
      </span>
      <span
        className={cn(
          "absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full text-[10px] font-bold ring-2 ring-card",
          done ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground",
        )}
      >
        {done ? <CheckCircle2 className="size-3" /> : n}
      </span>
    </span>
  );
}

function Field({
  label,
  icon: Icon,
  className,
  children,
}: {
  label: string;
  icon?: LucideIcon;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="flex items-center gap-1.5 text-sm font-medium">
        {Icon ? <Icon className="size-4 text-sky-600" /> : null}
        {label}
      </span>
      {children}
    </label>
  );
}

const STAT_ACCENT = {
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  green: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300",
  blue: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  red: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
} as const;

function Stat({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  accent: keyof typeof STAT_ACCENT;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5">
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg",
          STAT_ACCENT[accent],
        )}
      >
        <Icon className="size-4.5" />
      </span>
      <div>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-lg font-semibold leading-tight tabular-nums">{value}</div>
      </div>
    </div>
  );
}

function RowStatus({
  mapped,
  result,
}: {
  mapped: MappedRow;
  result?: SendResult;
}) {
  if (!mapped.payload) {
    return (
      <span
        className="flex min-w-0 flex-col text-xs text-destructive"
        title={mapped.errors.join("\n")}
      >
        <span className="flex items-center gap-1 font-medium">
          <XCircle className="size-3.5 shrink-0" /> Tidak siap
        </span>
        <span className="truncate opacity-80">{mapped.errors[0]}</span>
      </span>
    );
  }
  if (result?.state === "sending") {
    return (
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" /> Mengirim…
      </span>
    );
  }
  if (result?.state === "success") {
    return (
      <span className="flex items-center gap-1 text-xs font-medium text-teal-600">
        <CheckCircle2 className="size-3.5" /> Berhasil
      </span>
    );
  }
  if (result?.state === "failed") {
    return (
      <span
        className="flex min-w-0 flex-col text-xs text-orange-600"
        title={result.message}
      >
        <span className="flex items-center gap-1 font-medium">
          <XCircle className="size-3.5 shrink-0" /> Gagal
          {result.status ? ` (${result.status})` : ""}
        </span>
        <span className="truncate opacity-80">{result.message}</span>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1 text-xs font-medium text-emerald-600">
      <CheckCircle2 className="size-3.5" /> Siap
    </span>
  );
}

function JsonBlock({ value }: { value: unknown }) {
  return (
    <pre className="max-h-72 overflow-auto rounded-md bg-muted p-2 text-[11px] leading-relaxed">
      {typeof value === "string" ? value : JSON.stringify(value, null, 2)}
    </pre>
  );
}
