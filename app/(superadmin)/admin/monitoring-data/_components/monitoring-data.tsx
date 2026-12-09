"use client";

import { formatRupiah } from "@/constants/auth-constants";
import { basePath } from "@/constants/menu-sidebar";
import { MONITORING_TAGS } from "@/lib/monitoring/tags";
import type { KantorOption, NilaiTanahSkItem } from "@/lib/monitoring/types";
import { refreshMonitoring } from "@/app/Monitoring/actions";
import { ArrowDown, ArrowUp, Download, Loader2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import BarCharAnalisis from "./BarChart-analisis";
import { FilteringDataKota } from "./filter-data";
import DataTableMonitoring from "./table-data";

const HEADER = [
  "No",
  "Kantor Pertanahan",
  "Tahun Dibuat",
  "Nomor SK",
  "Valid Sampai",
  "Jumlah Zona",
  "Total Nilai Tanah",
  "Pertumbuhan",
  "Download",
];

/** Aturan data anomali (baris merah). Kode sama dengan keterangan di tabel. */
function anomalyCodes(item: NilaiTanahSkItem): string[] {
  const codes: string[] = [];
  if (item.nomorsk.trim().length < 5) codes.push("ND-01");
  if (item.jumlah_zona < 30) codes.push("ND-02");
  if (!item.total_nilai_tanah) codes.push("ND-03");
  return codes;
}

function ValidSampai({ value }: { value: string | null }) {
  if (!value) {
    return (
      <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
        Peta Masih Aktif
      </span>
    );
  }
  return (
    <>
      {new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(value))}
    </>
  );
}

function Growth({ value }: { value: number | null }) {
  if (value === null) return <>-</>;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${
        value > 0
          ? "bg-green-100 text-green-700"
          : value < 0
            ? "bg-red-100 text-red-700"
            : "bg-gray-100 text-gray-600"
      }`}
    >
      {value > 0 ? <ArrowUp className="h-3 w-3" /> : value < 0 ? <ArrowDown className="h-3 w-3" /> : null}
      {(value * 100).toFixed(2)}%
    </span>
  );
}

function DownloadButton({ item }: { item: NilaiTanahSkItem }) {
  const [loading, setLoading] = useState(false);

  const download = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        kantorid: item.kantorid,
        tahun: item.tahundibuat == null ? "" : String(item.tahundibuat),
        nomorsk: item.nomorsk,
        nama: item.nama ?? "",
      });
      const res = await fetch(`${basePath}/api/monitoring-data/shapefile?${params}`);
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message ?? `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const fileName =
        /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ??
        "ZNT.zip";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Shapefile diunduh", { description: fileName });
    } catch (err) {
      toast.error("Gagal mengunduh shapefile", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={download}
      disabled={loading}
      title={`Download shapefile (ZIP) ${item.nomorsk}`}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-60 cursor-pointer"
    >
      {loading ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
      SHP (.zip)
    </button>
  );
}

export default function MonitoringData({
  kantorList,
  selected,
  rows,
  errorMessage,
}: {
  kantorList: KantorOption[];
  selected: KantorOption | null;
  rows: NilaiTanahSkItem[];
  errorMessage: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [isRefreshing, startRefresh] = useTransition();
  const [currentPage, setPage] = useState(1);
  const [currentLimit, setLimit] = useState(10);

  const selectKantor = (kantor: KantorOption) => {
    startTransition(() => {
      router.push(`${pathname}?kantor=${encodeURIComponent(kantor.kantorid)}`, {
        scroll: false,
      });
    });
  };

  const refresh = () => {
    startRefresh(async () => {
      try {
        await refreshMonitoring(MONITORING_TAGS.nilaiTanah);
        toast.success("Data diperbarui dari database");
      } catch {
        toast.error("Gagal memperbarui data");
      }
    });
  };

  // Pertumbuhan dihitung terhadap baris sebelumnya di seluruh data (bukan
  // hanya halaman aktif), lalu tabel dipaginasi di sisi klien.
  const tableRows = useMemo(
    () =>
      rows.map((item, index) => {
        const prev = rows[index - 1];
        const growth =
          prev && prev.total_nilai_tanah
            ? (item.total_nilai_tanah - prev.total_nilai_tanah) / prev.total_nilai_tanah
            : null;
        const codes = anomalyCodes(item);

        return {
          isAnomaly: codes.length > 0,
          data: [
            index + 1,
            item.nama ?? "-",
            item.tahundibuat ?? "-",
            <div key="sk" className="flex items-center gap-2">
              <span>{item.nomorsk}</span>
              {codes.map((c) => (
                <span
                  key={c}
                  className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white"
                >
                  {c}
                </span>
              ))}
            </div>,
            <ValidSampai key="vs" value={item.validsampai} />,
            item.jumlah_zona.toLocaleString("id-ID"),
            <span key="tn" title={item.total_nilai_tanah.toLocaleString("id-ID")}>
              {formatRupiah(item.total_nilai_tanah)}
            </span>,
            <Growth key="g" value={index === 0 ? null : growth} />,
            <DownloadButton key="dl" item={item} />,
          ],
        };
      }),
    [rows],
  );

  const totalPages = Math.max(1, Math.ceil(rows.length / currentLimit));
  const pageRows = tableRows.slice(
    (currentPage - 1) * currentLimit,
    currentPage * currentLimit,
  );

  return (
    <div className="w-full">
      <FilteringDataKota
        kantorList={kantorList}
        selected={selected}
        isPending={isPending}
        isRefreshing={isRefreshing}
        totalSk={rows.length}
        onSelect={selectKantor}
        onRefresh={refresh}
      />

      {errorMessage && (
        <div className="mb-5 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      <div className="my-6">
        <BarCharAnalisis data={rows} isLoading={isPending || isRefreshing} />
      </div>

      <DataTableMonitoring
        title="Database Nilai Tanah"
        description={`Total nilai tanah per Nomor SK — ${selected?.nama ?? "-"}`}
        header={HEADER}
        data={pageRows}
        isLoading={isPending}
        totalData={rows.length}
        totalPages={totalPages}
        currentPage={currentPage}
        currentLimit={currentLimit}
        onChangePage={setPage}
        onChangeLimit={(limit) => {
          setLimit(limit);
          setPage(1);
        }}
      />
    </div>
  );
}
