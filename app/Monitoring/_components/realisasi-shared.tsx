"use client";

// Komponen & helper bersama untuk halaman realisasi
// (realisasi-kegiatan.tsx dan realisasi-kontrak.tsx).

import { memo, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, FileUp, ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { TableCell } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { Tahapan } from "@/lib/monitoring/types";
import { getZonaCapaian } from "@/lib/monitoring/zona";

// ======================================================
// CONSTANTS
// ======================================================

export const STAGE_POINT_IDS = new Set([3, 10, 17, 25]);
export const STAGE_POINT_IDS2 = new Set([4, 11, 18, 26]);
export const FINISHED_STAGE_IDS = new Set([29, 30]);

// Jumlah Kantor Wilayah (kontrak) per halaman.
// Pagination per kontrak supaya rowSpan tetap utuh.
export const PAGE_SIZE = 5;
export const SEARCH_DEBOUNCE_MS = 400;

// ======================================================
// FORMATTER (dibuat SEKALI, bukan setiap panggilan)
// ======================================================

const numberFormatter = new Intl.NumberFormat("id-ID");

const percentFormatter = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

// ======================================================
// HELPERS
// ======================================================

export function toNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export function formatNumber(value: number) {
  return numberFormatter.format(value);
}

export function formatPercent(value: number) {
  return `${percentFormatter.format(value)}%`;
}

export function normalize(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function formatDate(value: string | null | undefined) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return dateFormatter.format(date);
}

function getProgressColor(value: number) {
  if (value >= 100) return "bg-green-800";
  if (value >= 80) return "bg-green-600";
  if (value >= 60) return "bg-lime-500";
  if (value >= 40) return "bg-yellow-500";
  if (value >= 20) return "bg-orange-500";
  return "bg-red-500";
}

export function getProgressTextColor(value: number) {
  if (value >= 100) return "text-green-800";
  if (value >= 80) return "text-green-700";
  if (value >= 60) return "text-lime-700";
  if (value >= 40) return "text-yellow-700";
  if (value >= 20) return "text-orange-700";
  return "text-red-600";
}

function clampProgress(value: number) {
  return Math.min(100, Math.max(0, value));
}

const STATUS_BADGE_CLASS: Record<string, string> = {
  TERLAMBAT:
    "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-400",
  "TEPAT WAKTU":
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-400",
  SELESAI:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-400",
  "ON PROGRESS":
    "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-400",
  "JADWAL BELUM TERSEDIA":
    "border-gray-200 bg-gray-100 text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400",
};

const STATUS_BADGE_FALLBACK =
  "border-gray-200 bg-gray-50 text-gray-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400";

const SUMBER_ZONA_BADGE_CLASS: Record<string, string> = {
  "Data Final Zona":
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-400",
  "Data Progress Zona":
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-400",
};

// ======================================================
// HOOK: DEBOUNCE
// ======================================================

export function useDebounce<T>(value: T, delay = 400): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

// ======================================================
// PROGRESS BAR
// ======================================================

export const ProgressBar = memo(function ProgressBar({
  value,
  compact = false,
}: {
  value: number;
  compact?: boolean;
}) {
  return (
    <div className="min-w-27.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`font-bold tabular-nums ${getProgressTextColor(value)} ${
            compact ? "text-xs" : "text-sm"
          }`}
        >
          {formatPercent(value)}
        </span>

        {value >= 100 && (
          <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
        )}
      </div>

      <MiniBar value={value} className="h-2" />
    </div>
  );
});

// Bar tipis tanpa label. `transition-[width]` jauh lebih murah
// dibanding `transition-all` karena hanya menganimasikan lebar.
export const MiniBar = memo(function MiniBar({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  return (
    <div
      className={cn("w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-500 ${getProgressColor(
          value,
        )}`}
        style={{ width: `${clampProgress(value)}%` }}
      />
    </div>
  );
});

// ======================================================
// REALISASI BAR (label + persen + minibar)
// ======================================================

export const RealisasiBar = memo(function RealisasiBar({
  label,
  value,
  size = "sm",
}: {
  label: string;
  value: string | number | null | undefined;
  size?: "xs" | "sm";
}) {
  const number = toNumber(value);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground/80">
          {label}
        </span>

        <span
          className={cn(
            "font-bold tabular-nums",
            size === "xs" ? "text-xs" : "text-sm",
            getProgressTextColor(number),
          )}
        >
          {value != null ? formatPercent(number) : "-"}
        </span>
      </div>

      <MiniBar value={number} className="h-1.5" />
    </div>
  );
});

// ======================================================
// STAGE CELL
// ======================================================

const TimelineRow = memo(function TimelineRow({
  label,
  deadline,
  actual,
  status,
  tone,
}: {
  label: string;
  deadline: string | null;
  actual: string | null;
  status: string | null;
  tone: "blue" | "emerald";
}) {
  const iconWrap =
    tone === "blue"
      ? "bg-blue-100 dark:bg-blue-950"
      : "bg-emerald-100 dark:bg-emerald-950";
  const iconColor = tone === "blue" ? "text-blue-600" : "text-emerald-600";

  return (
    <div className="flex items-center gap-1.5">
      <div
        className={`flex size-4 shrink-0 items-center justify-center rounded-full ${iconWrap}`}
      >
        <CalendarDays className={`size-2.5 ${iconColor}`} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-semibold">{label}</span>
          <span className="text-[9px] text-muted-foreground">
            Deadline: {formatDate(deadline)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-1">
          <span className="text-[9px] text-muted-foreground">
            {formatDate(actual)}
          </span>

          <Badge
            variant="outline"
            className={cn(
              "whitespace-nowrap px-1 py-0 text-[8px] font-medium leading-4",
              (status && STATUS_BADGE_CLASS[status]) || STATUS_BADGE_FALLBACK,
            )}
          >
            {status || "-"}
          </Badge>
        </div>
      </div>
    </div>
  );
});

// Grid Sesuai / Tidak sesuai / Keseluruhan dari checklist QC.
const ChecklistGrid = memo(function ChecklistGrid({
  stage,
}: {
  stage: Tahapan;
}) {
  return (
    <div className="grid grid-cols-3 gap-1">
      <div className="rounded border bg-emerald-50/70 px-1 py-1 text-center dark:bg-emerald-950/20">
        <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
          {stage.sesuai}
        </p>
        <p className="text-[9px] text-muted-foreground">Sesuai</p>
      </div>

      <div className="rounded border bg-red-50/70 px-1 py-1 text-center dark:bg-red-950/20">
        <p className="text-xs font-bold text-red-700 dark:text-red-400">
          {stage.tidak_sesuai}
        </p>
        <p className="text-[9px] text-muted-foreground">Tidak sesuai</p>
      </div>

      <div className="rounded border bg-blue-50/70 px-1 py-1 text-center dark:bg-blue-950/20">
        <p className="text-xs font-bold text-blue-700 dark:text-blue-400">
          {stage.sesuai}/{stage.total_checklist}
        </p>
        <p className="text-[9px] text-muted-foreground">Keseluruhan</p>
      </div>
    </div>
  );
});

// Capaian titik (tahap 4) / zona (tahap 5) tanpa ringkasan checklist.
// Dipakai di blok Realisasi Fisik pada StageCellKontrak.
const StageTitikZona = memo(function StageTitikZona({
  stage,
}: {
  stage: Tahapan;
}) {
  const isPointStage = STAGE_POINT_IDS.has(stage.tahapan_kegiatan_id);
  const isPointStage2 = STAGE_POINT_IDS2.has(stage.tahapan_kegiatan_id);
  const zona = isPointStage2 ? getZonaCapaian(stage) : null;

  if (isPointStage) {
    const target = toNumber(stage.target_titik);
    const approved = toNumber(stage.total_approved);

    return (
      <div className="flex flex-col items-center gap-1 rounded-md border bg-muted/20 px-2 py-1.5">
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">
            Titik disetujui / Target
          </span>
          <span className="font-bold tabular-nums">
            {formatNumber(approved)}/{formatNumber(target)}
          </span>

          {target > 0 && approved >= target && (
            <div className="flex items-center gap-1">
              <span className="text-xs font-semibold text-emerald-600">
                100%
              </span>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (zona) {
    return (
      <div className="flex flex-col items-center gap-1 rounded-md border bg-muted/20 px-2 py-1.5">
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">
            Zona Std sesuai / Jumlah Zona
          </span>
          <span className="font-bold tabular-nums">
            {formatNumber(zona.sesuai)}/{formatNumber(zona.jumlah)}
          </span>
        </div>

        {zona.sumber && (
          <Badge
            variant="outline"
            className={cn(
              "px-1.5 py-0 text-[9px] font-medium leading-4",
              SUMBER_ZONA_BADGE_CLASS[zona.sumber] ?? STATUS_BADGE_FALLBACK,
            )}
          >
            Sumber: {zona.sumber}
          </Badge>
        )}
      </div>
    );
  }

  return null;
});

// Capaian checklist / titik / zona per tahapan.
// Dipakai oleh StageCell (kegiatan).
const StageCapaian = memo(function StageCapaian({ stage }: { stage: Tahapan }) {
  const isPointStage = STAGE_POINT_IDS.has(stage.tahapan_kegiatan_id);
  const isPointStage2 = STAGE_POINT_IDS2.has(stage.tahapan_kegiatan_id);
  const zona = isPointStage2 ? getZonaCapaian(stage) : null;

  return isPointStage ? (
    <div className="flex flex-col items-center justify-between gap-2 rounded-md border bg-muted/20 px-2 py-1.5">
      <div className="flex items-center gap-1.5 text-xs">
        <span className="text-muted-foreground">Titik disetujui / Target</span>

        <span className="font-bold tabular-nums">
          {formatNumber(toNumber(stage.total_approved))}/
          {formatNumber(toNumber(stage.target_titik))}
        </span>

        {toNumber(stage.target_titik) > 0 &&
          Math.min(
            toNumber(stage.total_approved) / toNumber(stage.target_titik),
            1,
          ) >= 1 && (
            <div className="flex items-center gap-1">
              <span className="text-xs font-semibold text-emerald-600">
                100%
              </span>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            </div>
          )}
      </div>

      <ChecklistSummaryText stage={stage} />
    </div>
  ) : zona ? (
    <div className="flex flex-col items-center justify-between gap-2 rounded-md border bg-muted/20 px-2 py-1.5">
      <div className="flex items-center gap-1.5 text-xs">
        <span className="text-muted-foreground">
          Zona Std sesuai / Jumlah Zona
        </span>
        <span className="font-bold tabular-nums">
          {formatNumber(zona.sesuai)}/{formatNumber(zona.jumlah)}
        </span>
      </div>

      {zona.sumber && (
        <Badge
          variant="outline"
          className={cn(
            "px-1.5 py-0 text-[9px] font-medium leading-4",
            SUMBER_ZONA_BADGE_CLASS[zona.sumber] ?? STATUS_BADGE_FALLBACK,
          )}
        >
          Sumber: {zona.sumber}
        </Badge>
      )}

      <ChecklistSummaryText stage={stage} />
    </div>
  ) : (
    <ChecklistGrid stage={stage} />
  );
});

function ChecklistSummaryText({ stage }: { stage: Tahapan }) {
  return (
    <div className="flex items-center gap-2 text-[10px]">
      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
        ✓ {stage.sesuai} Sesuai
      </span>

      <span className="font-semibold text-red-600 dark:text-red-400">
        ✕ {stage.tidak_sesuai} Tidak sesuai
      </span>

      <span className="font-semibold text-muted-foreground">
        {stage.sesuai}/{stage.total_checklist} Keseluruhan
      </span>
    </div>
  );
}

export const StageCell = memo(function StageCell({
  stage,
}: {
  stage?: Tahapan;
}) {
  if (!stage) {
    return (
      <TableCell className="min-w-70 border-l text-center align-middle">
        <span className="text-xs text-muted-foreground">-</span>
      </TableCell>
    );
  }

  const value = toNumber(stage.realisasi);

  return (
    <TableCell className="min-w-60 border-l p-2 align-top">
      <div className="space-y-2">
        {/* PROGRESS */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-muted-foreground">
              Realisasi tahapan
            </span>
            <span className="text-[10px] font-semibold tabular-nums">
              Bobot {stage.bobot}%
            </span>
          </div>
          <ProgressBar value={value} compact />
        </div>

        {/* CAPAIAN */}
        <StageCapaian stage={stage} />

        {/* TIMELINE */}
        <div className="space-y-1.5 border-t pt-2">
          <p className="text-[9px] font-bold tracking-wide text-muted-foreground">
            TIMELINE TAHAPAN
          </p>

          <TimelineRow
            label="Masuk Tahapan pada"
            deadline={stage.tgl_mulai_timeline}
            actual={stage.masuk_tahapan_at}
            status={stage.status_mulai}
            tone="blue"
          />

          <TimelineRow
            label="Keluar Tahapan pada"
            deadline={stage.tgl_selesai_timeline}
            actual={stage.keluar_tahapan_at}
            status={stage.status_selesai}
            tone="emerald"
          />
        </div>
      </div>
    </TableCell>
  );
});

// ======================================================
// STAGE CELL KONTRAK (detail-persentase-perusahaan & detail-pembaruan)
// Realisasi QC + capaian checklist, lalu Realisasi Fisik
// (jumlah_terupload / jumlah_file). Timeline tampil bila showTimeline.
// ======================================================

// Panel bertepi untuk memisahkan blok Realisasi QC dan Realisasi Fisik.
const SECTION_TONE = {
  indigo: {
    wrap: "border-indigo-200 dark:border-indigo-900",
    head: "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-300",
  },
  teal: {
    wrap: "border-teal-200 dark:border-teal-900",
    head: "border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-300",
  },
} as const;

function StageSection({
  title,
  icon: Icon,
  tone,
  children,
}: {
  title: string;
  icon: React.ElementType;
  tone: keyof typeof SECTION_TONE;
  children: React.ReactNode;
}) {
  const color = SECTION_TONE[tone];

  return (
    <section className={cn("overflow-hidden rounded-md border", color.wrap)}>
      <div
        className={cn(
          "flex items-center gap-1.5 border-b px-2 py-1 text-[10px] font-bold uppercase tracking-wide",
          color.head,
        )}
      >
        <Icon className="size-3 shrink-0" />
        {title}
      </div>

      <div className="space-y-2 p-2">{children}</div>
    </section>
  );
}

export const StageCellKontrak = memo(function StageCellKontrak({
  stage,
  showTimeline = false,
}: {
  stage?: Tahapan;
  // detail-persentase-perusahaan: di-hide, detail-pembaruan: ditampilkan
  showTimeline?: boolean;
}) {
  if (!stage) {
    return (
      <TableCell className="min-w-70 border-l text-center align-middle">
        <span className="text-xs text-muted-foreground">-</span>
      </TableCell>
    );
  }

  const realisasiQc = toNumber(stage.realisasi);
  const realisasiFisik = toNumber(stage.realisasi_fisik);
  const jumlahFile = toNumber(stage.jumlah_file);
  const jumlahTerupload = toNumber(stage.jumlah_terupload);
  const adaFile = stage.jumlah_file != null;

  return (
    <TableCell className="min-w-60 border-l p-2 align-top">
      <div className="space-y-2.5">
        <div className="flex justify-center">
          <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            Tahapan {stage.nama_tahapan}
          </span>
        </div>

        {/* ================= REALISASI QC ================= */}
        <StageSection
          title="Realisasi Kontrol Kualitas"
          icon={ShieldCheck}
          tone="indigo"
        >
          {stage.realisasi != null ? (
            <ProgressBar value={realisasiQc} compact />
          ) : (
            <p className="text-xs text-muted-foreground">-</p>
          )}

          <ChecklistGrid stage={stage} />
        </StageSection>

        {/* ============== REALISASI FISIK (upload file) ============== */}
        <StageSection title="Realisasi Fisik" icon={FileUp} tone="teal">
          {adaFile ? (
            <>
              <ProgressBar value={realisasiFisik} compact />

              <div className="grid grid-cols-3 gap-1">
                <div className="rounded border bg-emerald-50/70 px-1 py-1 text-center dark:bg-emerald-950/20">
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {formatNumber(jumlahTerupload)}
                  </p>
                  <p className="text-[9px] text-muted-foreground">Terunggah</p>
                </div>

                <div className="rounded border bg-red-50/70 px-1 py-1 text-center dark:bg-red-950/20">
                  <p className="text-xs font-bold text-red-700 dark:text-red-400">
                    {formatNumber(Math.max(jumlahFile - jumlahTerupload, 0))}
                  </p>
                  <p className="text-[9px] text-muted-foreground">
                    Belum diunggah
                  </p>
                </div>

                <div className="rounded border bg-blue-50/70 px-1 py-1 text-center dark:bg-blue-950/20">
                  <p className="text-xs font-bold text-blue-700 dark:text-blue-400">
                    {formatNumber(jumlahTerupload)}/{formatNumber(jumlahFile)}
                  </p>
                  <p className="text-[9px] text-muted-foreground">
                    Keseluruhan
                  </p>
                </div>
              </div>
            </>
          ) : (
            <p className="text-[10px] text-muted-foreground">
              Tidak ada file wajib pada tahapan ini
            </p>
          )}

          {/* Tahap 4 (titik) & Tahap 5 (zona) */}
          <StageTitikZona stage={stage} />
        </StageSection>

        {/* TIMELINE (hanya bila showTimeline) */}
        {showTimeline && (
          <div className="space-y-1.5 border-t pt-2">
            <p className="text-[9px] font-bold tracking-wide text-muted-foreground">
              TIMELINE TAHAPAN
            </p>

            <TimelineRow
              label="Masuk Tahapan pada"
              deadline={stage.tgl_mulai_timeline}
              actual={stage.masuk_tahapan_at}
              status={stage.status_mulai}
              tone="blue"
            />

            <TimelineRow
              label="Keluar Tahapan pada"
              deadline={stage.tgl_selesai_timeline}
              actual={stage.keluar_tahapan_at}
              status={stage.status_selesai}
              tone="emerald"
            />
          </div>
        )}
      </div>
    </TableCell>
  );
});

// ======================================================
// TIMELINE BERKAS (tahap 1 s.d. tahap Pelaporan)
// ======================================================

export type TimelineBerkas = {
  mulai: string | null;
  selesai: string | null;
  aktualMulai: string | null;
  aktualSelesai: string | null;
  status: string;
  /** Persentase waktu berjalan per hari ini (0-100), null bila jadwal tidak lengkap. */
  progressWaktu: number | null;
  /** Hari ke-berapa per hari ini (dibatasi 0..totalHari). */
  hariBerjalan: number;
  /** Total hari jadwal (mulai s.d. selesai, inklusif). */
  totalHari: number;
  /** Jumlah hari melewati tgl selesai (aktual selesai atau hari ini). */
  hariTerlambat: number;
  /** Asal jadwal: per tahapan (kegiatan_timeline) atau tanggal kegiatan. */
  sumberJadwal: "tahapan" | "kegiatan" | null;
};

/** Pilihan filter status timeline (sama dengan badge bar timeline). */
export type TimelineFilter =
  | "Filter Timeline"
  | "TEPAT WAKTU"
  | "ON PROGRESS"
  | "TERLAMBAT";

export const TIMELINE_FILTER_ITEMS: { value: TimelineFilter; label: string }[] = [
  { value: "Filter Timeline", label: "Filter Timeline" },
  { value: "TEPAT WAKTU", label: "Tepat Waktu" },
  { value: "ON PROGRESS", label: "On Progress" },
  { value: "TERLAMBAT", label: "Terlambat" },
];

/** Jadwal cadangan bila berkas tidak punya jadwal per tahapan. */
export type JadwalKegiatan = {
  mulai?: string | null;
  selesai?: string | null;
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toDateOnly(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

/**
 * Mulai   : tgl_mulai_timeline tahapan pertama (urutan terkecil).
 * Selesai : tgl_selesai_timeline tahapan "Pelaporan"
 *           (fallback: tahapan terakhir yang punya jadwal).
 * Status  : dibandingkan dengan keluar_tahapan_at tahap Pelaporan,
 *           atau dengan hari ini bila tahap Pelaporan belum selesai.
 * Cadangan: bila tahapan tidak punya jadwal sama sekali (berkas APBN/APBD),
 *           dipakai tanggal mulai/selesai kegiatan (`fallback`).
 */
export function getTimelineBerkas(
  tahapan: Tahapan[],
  fallback?: JadwalKegiatan,
): TimelineBerkas {
  const sorted = [...tahapan]
    .filter((s) => !FINISHED_STAGE_IDS.has(s.tahapan_kegiatan_id))
    .sort((a, b) => a.urutan - b.urutan);

  const first = sorted[0];
  const last =
    sorted.find((s) => normalize(s.nama_tahapan).includes("pelaporan")) ??
    [...sorted].reverse().find((s) => s.tgl_selesai_timeline) ??
    sorted[sorted.length - 1];

  const jadwalTahapan = sorted.some(
    (s) => s.tgl_mulai_timeline || s.tgl_selesai_timeline,
  );
  const pakaiKegiatan =
    !jadwalTahapan && !!(fallback?.mulai || fallback?.selesai);

  const mulai = pakaiKegiatan
    ? (fallback?.mulai ?? null)
    : (first?.tgl_mulai_timeline ?? null);
  const selesai = pakaiKegiatan
    ? (fallback?.selesai ?? null)
    : (last?.tgl_selesai_timeline ?? null);
  const sumberJadwal = jadwalTahapan
    ? "tahapan"
    : pakaiKegiatan
      ? "kegiatan"
      : null;
  const aktualMulai = first?.masuk_tahapan_at ?? null;
  const aktualSelesai = last?.keluar_tahapan_at ?? null;

  const deadline = toDateOnly(selesai);
  const aktual = toDateOnly(aktualSelesai);

  let status: string;
  if (!deadline) {
    // Tanpa jadwal (mis. berkas APBN/APBD): status dari history saja.
    if (aktual) status = "SELESAI";
    else if (aktualMulai) status = "ON PROGRESS";
    else if (!mulai) status = "JADWAL BELUM TERSEDIA";
    else status = "Berkas Belum Dimulai";
  } else if (aktual) {
    status = aktual <= deadline ? "TEPAT WAKTU" : "TERLAMBAT";
  } else {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    status = today > deadline ? "TERLAMBAT" : "ON PROGRESS";
  }

  // Progres waktu per hari ini: (hari berjalan) / (total hari jadwal).
  const start = toDateOnly(mulai);
  let progressWaktu: number | null = null;
  let hariBerjalan = 0;
  let totalHari = 0;

  if (start && deadline && deadline >= start) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    totalHari =
      Math.round((deadline.getTime() - start.getTime()) / MS_PER_DAY) + 1;
    const elapsed =
      Math.round((today.getTime() - start.getTime()) / MS_PER_DAY) + 1;
    hariBerjalan = Math.min(Math.max(elapsed, 0), totalHari);
    progressWaktu = (hariBerjalan / totalHari) * 100;
  }

  // Keterlambatan: dari tgl selesai jadwal ke tgl keluar Pelaporan,
  // atau ke hari ini bila Pelaporan belum selesai.
  let hariTerlambat = 0;
  if (deadline) {
    const end = aktual ?? new Date(new Date().setHours(0, 0, 0, 0));
    hariTerlambat = Math.max(
      0,
      Math.round((end.getTime() - deadline.getTime()) / MS_PER_DAY),
    );
  }

  return {
    mulai,
    selesai,
    aktualMulai,
    aktualSelesai,
    status,
    progressWaktu,
    hariBerjalan,
    totalHari,
    hariTerlambat,
    sumberJadwal,
  };
}

function getTimeProgressColor(value: number, status: string) {
  if (status === "TERLAMBAT") return "bg-red-500";
  if (status === "TEPAT WAKTU" || status === "SELESAI") return "bg-emerald-600";
  if (value >= 90) return "bg-amber-500";
  return "bg-blue-500";
}

/**
 * Bar progres waktu. Bila terlambat, bar dibagi dua: hijau = seluruh
 * jadwal (100%), merah = hari keterlambatan, diskalakan agar total
 * panjang tetap satu bar penuh. Persentase maksimal 100%.
 */
const TimeProgressBar = memo(function TimeProgressBar({
  timeline,
}: {
  timeline: TimelineBerkas;
}) {
  const progress = timeline.progressWaktu ?? 0;
  const late = timeline.hariTerlambat;
  const total = timeline.totalHari + late;

  const greenWidth =
    late > 0 ? (timeline.totalHari / total) * 100 : clampProgress(progress);
  const redWidth = late > 0 ? (late / total) * 100 : 0;

  return (
    <div className="space-y-1 pt-0.5" suppressHydrationWarning>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold text-foreground/80">
          Progres Waktu
        </span>

        <span
          className="text-[10px] font-bold tabular-nums"
          suppressHydrationWarning
        >
          {formatPercent(Math.min(progress, 100))}
        </span>
      </div>

      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full transition-[width] duration-500",
            late > 0
              ? "rounded-l-full bg-emerald-600"
              : cn(
                  "rounded-full",
                  getTimeProgressColor(progress, timeline.status),
                ),
          )}
          style={{ width: `${greenWidth}%` }}
          suppressHydrationWarning
        />
        {late > 0 && (
          <div
            className="h-full rounded-r-full bg-red-500 transition-[width] duration-500"
            style={{ width: `${redWidth}%` }}
            suppressHydrationWarning
          />
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <p
          className="text-[9px] tabular-nums text-muted-foreground"
          suppressHydrationWarning
        >
          Hari ke-{timeline.hariBerjalan} dari {timeline.totalHari} hari
        </p>

        {late > 0 && (
          <p
            className="text-[9px] font-semibold tabular-nums text-red-600 dark:text-red-400"
            suppressHydrationWarning
          >
            Terlambat {late} hari
          </p>
        )}
      </div>
    </div>
  );
});

export const TimelineBerkasInfo = memo(function TimelineBerkasInfo({
  timeline,
}: {
  timeline: TimelineBerkas;
}) {
  return (
    <div className="space-y-1 rounded-md border bg-muted/20 px-2 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-[10px] font-semibold">
          <CalendarDays className="size-3 text-blue-600" />
          Timeline
        </span>

        <Badge
          variant="outline"
          className={cn(
            "whitespace-nowrap px-1 py-0 text-[8px] font-medium leading-4",
            STATUS_BADGE_CLASS[timeline.status] || STATUS_BADGE_FALLBACK,
          )}
        >
          {timeline.status}
        </Badge>
      </div>

      {timeline.mulai || timeline.selesai ? (
        <p className="text-[10px] tabular-nums text-muted-foreground">
          {formatDate(timeline.mulai)} s.d. {formatDate(timeline.selesai)}
          {timeline.sumberJadwal === "kegiatan" && (
            <span className="block text-[9px]">(jadwal kegiatan)</span>
          )}
        </p>
      ) : (
        // Jadwal belum ada: tampilkan tanggal aktual dari history
        <p className="text-[10px] tabular-nums text-muted-foreground">
          Mulai: {formatDate(timeline.aktualMulai)}
        </p>
      )}

      {timeline.progressWaktu != null && (
        <TimeProgressBar timeline={timeline} />
      )}

      {timeline.aktualSelesai && (
        <p className="text-[9px] text-muted-foreground">
          Pelaporan selesai: {formatDate(timeline.aktualSelesai)}
        </p>
      )}
    </div>
  );
});

// ======================================================
// SUMMARY CARD
// ======================================================

export const SummaryCard = memo(function SummaryCard({
  title,
  value,
  description,
  icon: Icon,
  color,
}: {
  title: string;
  value: string;
  description: string;
  icon: React.ElementType;
  color: string;
}) {
  return (
    <Card className="shadow-sm">
      <CardContent className="flex items-start justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{title}</p>

          <p className="mt-2 truncate text-lg font-bold tracking-tight sm:text-xl">
            {value}
          </p>

          <p className="mt-1 text-[11px] text-muted-foreground">
            {description}
          </p>
        </div>

        <div
          className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${color}`}
        >
          <Icon className="size-5" />
        </div>
      </CardContent>
    </Card>
  );
});
