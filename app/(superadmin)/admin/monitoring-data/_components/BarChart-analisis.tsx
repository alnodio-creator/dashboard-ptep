"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type {
  NameType,
  ValueType,
} from "recharts/types/component/DefaultTooltipContent";

import { TrendingUp } from "lucide-react";

import { formatRupiah } from "@/constants/auth-constants";
import type { NilaiTanahSkItem } from "@/lib/monitoring/types";

type ChartPoint = {
  idx: number;
  label: string;
  total: number;
  item: NilaiTanahSkItem;
};

const formatTanggal = (iso: string, month: "short" | "long" = "short") =>
  new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month,
    year: "numeric",
  }).format(new Date(iso));

const rupiahPenuh = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

function ChartTooltip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  const point = payload?.[0]?.payload as ChartPoint | undefined;
  if (!active || !point) return null;
  const { item } = point;

  return (
    <div className="min-w-56 rounded-lg border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-lg">
      <p className="font-semibold">{item.nomorsk}</p>
      <p className="text-xs text-muted-foreground">
        Tahun dibuat {item.tahundibuat ?? "-"} ·{" "}
        {item.validsampai ? (
          <>Valid sampai {formatTanggal(item.validsampai, "long")}</>
        ) : (
          <span className="font-semibold text-emerald-600">Peta Masih Aktif</span>
        )}
      </p>
      <div className="mt-2 flex items-center gap-2">
        <span className="size-2.5 rounded-full bg-blue-600" />
        <span className="text-muted-foreground">Total Nilai Tanah</span>
      </div>
      <p className="text-base font-bold">{formatRupiah(item.total_nilai_tanah)}</p>
      <p className="text-xs text-muted-foreground">{rupiahPenuh(item.total_nilai_tanah)}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {item.jumlah_zona.toLocaleString("id-ID")} zona
      </p>
    </div>
  );
}

export default function BarCharAnalisis({
  data,
  isLoading = false,
}: {
  data: NilaiTanahSkItem[];
  isLoading?: boolean;
}) {
  // Data sudah terurut validsampai ASC NULLS LAST dari query. Sumbu X memakai
  // indeks supaya titik dengan tanggal yang sama tetap punya tooltip sendiri.
  const chartData: ChartPoint[] = data.map((item, idx) => ({
    idx,
    label: item.validsampai ? formatTanggal(item.validsampai) : "Masih Aktif",
    total: item.total_nilai_tanah,
    item,
  }));

  return (
    <div className="w-full rounded-xl border border-t-4 border-t-cyan-500 bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300">
          <TrendingUp className="size-5" />
        </span>
        <div>
          <h3 className="text-base font-bold tracking-tight">Pertumbuhan Nilai Tanah</h3>
          <p className="text-sm text-muted-foreground">
            Total nilai tanah (Σ rata-rata × luas) per Nomor SK berdasarkan masa
            berlaku peta. Arahkan kursor ke titik untuk melihat nilainya.
          </p>
        </div>
      </div>

      <div className="relative h-100 w-full">
        {chartData.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-muted-foreground">
              Tidak ada data untuk ditampilkan
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 20, right: 30, left: 30, bottom: 30 }}
            >
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis
                dataKey="idx"
                type="category"
                tickFormatter={(i: number) => chartData[i]?.label ?? ""}
                tick={{ fontSize: 12 }}
                angle={-30}
                textAnchor="end"
                height={70}
                interval="preserveStartEnd"
              />
              <YAxis
                tick={{ fontSize: 12 }}
                width={90}
                tickFormatter={(value) => formatRupiah(Number(value))}
              />
              <Tooltip
                content={ChartTooltip}
                cursor={{ stroke: "#2563eb", strokeDasharray: "3 3" }}
                wrapperStyle={{ zIndex: 20, outline: "none" }}
              />
              <Line
                type="monotone"
                dataKey="total"
                name="Total Nilai Tanah"
                stroke="#2563eb"
                strokeWidth={3}
                dot={{ r: 5, strokeWidth: 2, fill: "#fff" }}
                activeDot={{ r: 8, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}

        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-background/70">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-muted border-t-primary" />
          </div>
        )}
      </div>
    </div>
  );
}
