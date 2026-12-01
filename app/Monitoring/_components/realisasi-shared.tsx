"use client";

// Komponen & helper bersama untuk halaman realisasi
// (realisasi-kegiatan.tsx dan realisasi-kontrak.tsx).

import { memo, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2 } from "lucide-react";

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
  const isPointStage = STAGE_POINT_IDS.has(stage.tahapan_kegiatan_id);
  const isPointStage2 = STAGE_POINT_IDS2.has(stage.tahapan_kegiatan_id);
  const zona = isPointStage2 ? getZonaCapaian(stage) : null;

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
        {isPointStage ? (
          <div className="flex flex-col items-center justify-between gap-2 rounded-md border bg-muted/20 px-2 py-1.5">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">
                Titik disetujui / Target
              </span>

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
          </div>
        ) : (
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
        )}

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
