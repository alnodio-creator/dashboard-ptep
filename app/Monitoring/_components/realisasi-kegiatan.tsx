"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";

import {
  CheckCircle2,
  MapPin,
  Search,
  RefreshCw,
  FileText,
  Wallet,
  Building2,
  ChartNoAxesCombined,
  Clock3,
  ChevronLeft,
  ChevronRight,
  Printer,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { formatRupiah } from "@/constants/auth-constants";
import { cn } from "@/lib/utils";
import type {
  BerkasKegiatan,
  JenisKegiatan,
  KanwilKegiatan,
  StatusFilter,
  Tahapan,
} from "@/lib/monitoring/types";

import PrintTable from "./print-realisasi-kegiatan";
import { MONITORING_TAGS } from "@/lib/monitoring/tags";
import { useServerRefresh } from "./use-server-refresh";
import {
  FINISHED_STAGE_IDS,
  PAGE_SIZE,
  ProgressBar,
  RealisasiBar,
  SEARCH_DEBOUNCE_MS,
  STAGE_POINT_IDS,
  STAGE_POINT_IDS2,
  StageCellKontrak,
  SummaryCard,
  TimelineBerkasInfo,
  formatNumber,
  formatPercent,
  getTimelineBerkas,
  normalize,
  toNumber,
  useDebounce,
} from "./realisasi-shared";

type AnggaranFilter = "Filter Anggaran" | "PHLN" | "APBN" | "APBD";

type TimelineFilter =
  | "Filter Timeline"
  | "TEPAT WAKTU"
  | "ON PROGRESS"
  | "TERLAMBAT";

const TIMELINE_FILTER_ITEMS: { value: TimelineFilter; label: string }[] = [
  { value: "Filter Timeline", label: "Filter Timeline" },
  { value: "TEPAT WAKTU", label: "Tepat Waktu" },
  { value: "ON PROGRESS", label: "On Progress" },
  { value: "TERLAMBAT", label: "Terlambat" },
];

const JENIS_KEGIATAN: JenisKegiatan[] = ["Pembaruan", "Pembuatan"];

// ======================================================
// KANWIL CELL (kolom kiri, rowSpan)
// ======================================================

const KanwilCell = memo(function KanwilCell({
  contract,
  rowSpan,
  number,
}: {
  contract: KanwilKegiatan;
  rowSpan: number;
  number: number;
}) {
  return (
    <>
      <TableCell
        rowSpan={rowSpan}
        className="sticky left-0 z-20 border-r bg-background text-center align-middle font-bold"
      >
        {number}
      </TableCell>

      <TableCell
        rowSpan={rowSpan}
        className="min-w-52 border-r bg-background align-middle"
      >
        <div className="min-w-52 space-y-2">
          <div className="flex items-center gap-2">
            <Building2 className="size-4 shrink-0 text-blue-600" />
            <span className="text-sm font-bold">{contract.Kanwil}</span>
          </div>

          <Badge variant="outline" className="text-[10px]">
            {contract.total_berkas} Berkas
          </Badge>

          <div className="pt-2">
            <p className="text-[10px] text-muted-foreground">Nama Kegiatan</p>
            <p className="break-all text-xs font-semibold">
              {contract.nama_kegiatan}
            </p>
          </div>

          <div>
            <p className="text-[10px] text-muted-foreground">Anggaran</p>
            <p className="text-xs font-bold tabular-nums">
              {formatRupiah(toNumber(contract.anggaran))}
            </p>
          </div>

          <RealisasiBar
            label="Realisasi Kontrol Kualitas Kantor Wilayah"
            value={contract.realisasi_qc}
            size="xs"
          />

          <RealisasiBar
            label="Realisasi Fisik Kantor Wilayah"
            value={contract.realisasi_fisik}
            size="xs"
          />

          <div className="pt-2">
            <p className="mb-1.5 text-[10px] text-muted-foreground">
              Status Kegiatan
            </p>

            {contract.seluruh_berkas_selesai === true ? (
              <Badge className="gap-1.5 border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-50">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Seluruh Kabupaten Selesai
              </Badge>
            ) : (
              <Badge className="gap-1.5 border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700 hover:bg-amber-50">
                <Clock3 className="h-3.5 w-3.5" />
                Masih dalam Proses
              </Badge>
            )}
          </div>
        </div>
      </TableCell>
    </>
  );
});

// ======================================================
// RECORD ROW (satu baris kabupaten)
// ======================================================

const RecordRow = memo(function RecordRow({
  record,
  stages,
  kanwilCell,
}: {
  record: BerkasKegiatan;
  stages: Tahapan[];
  kanwilCell: React.ReactNode;
}) {
  // Map tahapan dibuat sekali per record, bukan di setiap render.
  const stageMap = useMemo(
    () =>
      new Map((record.tahapan ?? []).map((s) => [s.tahapan_kegiatan_id, s])),
    [record.tahapan],
  );

  const timeline = useMemo(
    () =>
      getTimelineBerkas(record.tahapan ?? [], {
        mulai: record.tgl_mulai_kegiatan,
        selesai: record.tgl_selesai_kegiatan,
      }),
    [record.tahapan, record.tgl_mulai_kegiatan, record.tgl_selesai_kegiatan],
  );

  return (
    <TableRow className="hover:bg-muted/30">
      {kanwilCell}

      {/* KABUPATEN */}
      <TableCell className="sticky left-14 z-20 min-w-52 border-r bg-background align-middle">
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-sm font-semibold">
            <MapPin className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{record.kabupaten || "-"}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="text-[10px]">
              {record.skala || "-"}
            </Badge>

            <Badge variant="secondary" className="text-[10px]">
              {record.no_berkas || "-"}
            </Badge>

            <Badge variant="secondary" className="text-[10px]">
              {record.nama_anggaran || "-"}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={
                record.seluruh_tahapan_selesai
                  ? "gap-1.5 border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-400"
                  : "gap-1.5 border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-400"
              }
            >
              {record.seluruh_tahapan_selesai ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <Clock3 className="h-3.5 w-3.5" />
              )}

              {record.seluruh_tahapan_selesai ? "Selesai" : "Dalam Proses"}
            </Badge>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-muted-foreground">Anggaran</span>

            <Badge
              variant="secondary"
              className="w-fit gap-1.5 border border-green-200 bg-green-50 px-2 py-1 text-[10px] font-semibold text-green-700 hover:bg-green-50"
            >
              <Wallet className="h-3 w-3" />
              {formatRupiah(toNumber(record.anggaran))}
            </Badge>
          </div>

          <RealisasiBar
            label="Realisasi Kontrol Kualitas"
            value={record.realisasi_qc}
          />

          <RealisasiBar
            label="Realisasi Fisik"
            value={record.realisasi_fisik}
          />

          <TimelineBerkasInfo timeline={timeline} />
        </div>
      </TableCell>

      {/* TAHAPAN (timeline tetap ditampilkan) */}
      {stages.map((definition) => (
        <StageCellKontrak
          key={definition.tahapan_kegiatan_id}
          stage={stageMap.get(definition.tahapan_kegiatan_id)}
          // showTimeline
        />
      ))}
    </TableRow>
  );
});

// ======================================================
// CONTRACT GROUP (semua baris satu Kantor Wilayah)
// ======================================================

const ContractGroup = memo(function ContractGroup({
  contract,
  number,
  stages,
}: {
  contract: KanwilKegiatan;
  number: number;
  stages: Tahapan[];
}) {
  const details = contract.detail ?? [];

  return (
    <>
      {details.map((record, index) => (
        <RecordRow
          key={`${contract.kanwilid}-${record.berkas_id}`}
          record={record}
          stages={stages}
          kanwilCell={
            index === 0 ? (
              <KanwilCell
                contract={contract}
                rowSpan={details.length}
                number={number}
              />
            ) : null
          }
        />
      ))}
    </>
  );
});

// ======================================================
// MAIN COMPONENT
// ======================================================

export default function RealisasiKegiatan({
  jenis,
  contracts,
}: {
  jenis: JenisKegiatan;
  contracts: KanwilKegiatan[];
}) {
  const pathname = usePathname();
  const { isPending, refresh, navigate } = useServerRefresh(
    MONITORING_TAGS.realisasiKegiatan,
  );
  // `searchInput` mengikuti ketikan (ringan, hanya re-render input),
  // `search` baru berubah setelah user berhenti mengetik.
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounce(searchInput, SEARCH_DEBOUNCE_MS);

  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>("Filter Status");
  const [anggaranFilter, setAnggaranFilter] =
    useState<AnggaranFilter>("Filter Anggaran");
  const [timelineFilter, setTimelineFilter] =
    useState<TimelineFilter>("Filter Timeline");

  // Halaman disimpan bersama kunci filter saat halaman itu dipilih.
  // Jika filter berubah, kunci tidak cocok → halaman otomatis kembali ke 1,
  // tanpa useEffect dan tanpa render ganda.
  const filterKey = `${search}|${statusFilter}|${anggaranFilter}|${timelineFilter}`;
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;

  const tableRef = useRef<HTMLDivElement>(null);
  const listTopRef = useRef<HTMLDivElement>(null);

  // State untuk fitur cetak
  const [isPrinting, setIsPrinting] = useState(false);
  const handlePrint = () => setIsPrinting(true);
  const handlePrintDone = useCallback(() => setIsPrinting(false), []);

  // Data sudah diambil di server (lib/monitoring/sql), cukup
  // scroll ke tabel saat halaman pertama kali tampil.
  useEffect(() => {
    tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  // ====================================================
  // DEFINISI TAHAPAN
  // ====================================================

  const stages = useMemo(() => {
    const stageMap = new Map<number, Tahapan>();

    for (const contract of contracts) {
      for (const record of contract.detail ?? []) {
        for (const stage of record.tahapan ?? []) {
          if (FINISHED_STAGE_IDS.has(stage.tahapan_kegiatan_id)) continue;

          if (!stageMap.has(stage.tahapan_kegiatan_id)) {
            stageMap.set(stage.tahapan_kegiatan_id, stage);
          }
        }
      }
    }

    return Array.from(stageMap.values()).sort((a, b) => a.urutan - b.urutan);
  }, [contracts]);

  // ====================================================
  // INDEX PENCARIAN
  // Dihitung sekali saat data berubah, jadi saat filter
  // cukup satu `includes` per baris (bukan 6x normalize).
  // ====================================================

  const searchIndex = useMemo(() => {
    const kanwilText = new Map<string, string>();
    const recordText = new Map<number, string>();

    for (const contract of contracts) {
      kanwilText.set(
        contract.kanwilid,
        `${normalize(contract.Kanwil)} ${normalize(contract.kanwilid)}`,
      );

      for (const record of contract.detail ?? []) {
        recordText.set(
          record.berkas_id,
          [
            record.kabupaten,
            record.no_berkas,
            record.no_kontrak,
            record.skala,
            record.nama_perusahaan,
          ]
            .map(normalize)
            .join(" "),
        );
      }
    }

    return { kanwilText, recordText };
  }, [contracts]);

  // Status timeline per berkas, sama dengan badge pada bar timeline kabupaten.
  const timelineStatus = useMemo(() => {
    const map = new Map<number, string>();

    for (const contract of contracts) {
      for (const record of contract.detail ?? []) {
        const { status } = getTimelineBerkas(record.tahapan ?? [], {
          mulai: record.tgl_mulai_kegiatan,
          selesai: record.tgl_selesai_kegiatan,
        });
        map.set(record.berkas_id, status);
      }
    }

    return map;
  }, [contracts]);

  // ====================================================
  // FILTER
  // ====================================================

  const filteredContracts = useMemo(() => {
    const keyword = normalize(search);
    const anggaranKeyword =
      anggaranFilter === "Filter Anggaran" ? "" : normalize(anggaranFilter);

    const result: KanwilKegiatan[] = [];

    for (const contract of contracts) {
      const kanwilMatch =
        !!keyword &&
        (searchIndex.kanwilText.get(contract.kanwilid) ?? "").includes(keyword);

      const detail = (contract.detail ?? []).filter((record) => {
        if (statusFilter === "selesai" && !record.seluruh_tahapan_selesai) {
          return false;
        }
        if (statusFilter === "belum" && record.seluruh_tahapan_selesai) {
          return false;
        }

        if (
          anggaranKeyword &&
          !normalize(record.nama_anggaran).includes(anggaranKeyword)
        ) {
          return false;
        }

        if (
          timelineFilter !== "Filter Timeline" &&
          timelineStatus.get(record.berkas_id) !== timelineFilter
        ) {
          return false;
        }

        if (!keyword || kanwilMatch) return true;

        return (searchIndex.recordText.get(record.berkas_id) ?? "").includes(
          keyword,
        );
      });

      if (detail.length > 0) result.push({ ...contract, detail });
    }

    return result;
  }, [
    contracts,
    searchIndex,
    timelineStatus,
    search,
    statusFilter,
    anggaranFilter,
    timelineFilter,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredContracts.length / PAGE_SIZE),
  );
  const currentPage = Math.min(page, totalPages);

  const pagedContracts = useMemo(
    () =>
      filteredContracts.slice(
        (currentPage - 1) * PAGE_SIZE,
        currentPage * PAGE_SIZE,
      ),
    [filteredContracts, currentPage],
  );

  const totalFilteredRows = useMemo(
    () => filteredContracts.reduce((sum, c) => sum + c.detail.length, 0),
    [filteredContracts],
  );

  const goToPage = (next: number) => {
    setPageState({ key: filterKey, page: next });
    listTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // ====================================================
  // SUMMARY
  // ====================================================

  const summary = useMemo(() => {
    let totalAnggaran = 0;
    let totalBerkas = 0;
    let totalSelesai = 0;
    let totalRealisasi = 0;
    const kabupatenSet = new Set<string>();

    for (const contract of contracts) {
      const details = contract.detail ?? [];

      totalAnggaran += toNumber(contract.anggaran);
      totalBerkas += details.length;
      totalRealisasi += toNumber(contract.realisasi_fisik) * details.length;

      for (const item of details) {
        if (item.seluruh_tahapan_selesai) totalSelesai++;

        const key = normalize(item.kabupaten);
        if (key) kabupatenSet.add(key);
      }
    }

    return {
      totalAnggaran,
      totalBerkas,
      totalSelesai,
      totalProses: totalBerkas - totalSelesai,
      totalKabupaten: kabupatenSet.size,
      realisasi: totalBerkas > 0 ? totalRealisasi / totalBerkas : 0,
    };
  }, [contracts]);

  const allDone =
    summary.totalBerkas > 0 && summary.totalSelesai === summary.totalBerkas;

  // Indikator "sedang menyaring" selama debounce berjalan
  const isTyping = searchInput !== search;

  return (
    <div
      className={cn(
        "space-y-5 p-4 transition-opacity md:p-6",
        isPending && "pointer-events-none opacity-60",
      )}
      aria-busy={isPending}
    >
      {/* MENU PEMBARUAN / PEMBUATAN */}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {JENIS_KEGIATAN.map((item) => (
          <Button
            key={item}
            variant={jenis === item ? "default" : "outline"}
            onClick={() => {
              if (item !== jenis) {
                navigate(`${pathname}?jenis=${item.toLowerCase()}`);
              }
            }}
            className={
              jenis === item ? "bg-blue-600 text-white hover:bg-blue-700" : ""
            }
          >
            {item}
          </Button>
        ))}
      </div>

      {/* HEADER */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Building2 className="size-5 text-blue-600" />

            <h3 className="text-base font-bold">
              Monitoring Realisasi Kegiatan ILASPP - {jenis}
            </h3>
          </div>

          <p className="mt-1 text-sm text-muted-foreground">
            Monitoring progres perusahaan, kabupaten, checklist, dan timeline
            seluruh kontrak.
          </p>

          <div className="mt-2 flex flex-wrap gap-2">
            <Badge variant="outline">
              {formatNumber(contracts.length)} Kontrak
            </Badge>

            <Badge variant="outline">
              {formatNumber(summary.totalBerkas)} Berkas
            </Badge>
          </div>
        </div>

        {/* TOMBOL DI POJOK KANAN ATAS */}
        <div className="flex items-center gap-2 print:hidden">
          <Button
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={isPending}
          >
            <RefreshCw
              className={`mr-2 size-3.5 ${isPending ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>

          <Button
            size="sm"
            onClick={handlePrint}
            disabled={isPrinting || filteredContracts.length === 0}
          >
            <Printer className="mr-2 size-3.5" />
            {isPrinting ? "Menyiapkan..." : "Cetak"}
          </Button>
        </div>
      </div>

      {/* SUMMARY */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <SummaryCard
          title="Total Anggaran"
          value={formatRupiah(summary.totalAnggaran)}
          description="Akumulasi seluruh kontrak"
          icon={Wallet}
          color="bg-blue-100 text-blue-700"
        />
        <SummaryCard
          title="Total Berkas"
          value={formatNumber(summary.totalBerkas)}
          description={`${summary.totalSelesai} selesai · ${summary.totalProses} proses`}
          icon={FileText}
          color="bg-violet-100 text-violet-700"
        />
        <SummaryCard
          title="Kabupaten / Kota"
          value={formatNumber(summary.totalKabupaten)}
          description="Wilayah seluruh kontrak"
          icon={MapPin}
          color="bg-amber-100 text-amber-700"
        />
        <SummaryCard
          title="Realisasi Fisik"
          value={formatPercent(summary.realisasi)}
          description="Rata-rata berbobot jumlah berkas"
          icon={ChartNoAxesCombined}
          color="bg-emerald-100 text-emerald-700"
        />
      </div>

      {/* OVERALL PROGRESS */}
      <Card ref={tableRef} className="shadow-sm">
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">Progres Keseluruhan</p>
              <p className="text-xs text-muted-foreground">
                Akumulasi realisasi fisik seluruh berkas dari semua kontrak
              </p>
            </div>

            <Badge
              variant="outline"
              className={
                allDone
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-blue-200 bg-blue-50 text-blue-700"
              }
            >
              {allDone ? "Seluruh Berkas Selesai" : "Dalam Proses"}
            </Badge>
          </div>

          <ProgressBar value={summary.realisasi} />

          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>
              {summary.totalSelesai} dari {summary.totalBerkas} berkas selesai
            </span>
            <span>{summary.totalProses} berkas dalam proses</span>
          </div>
        </CardContent>
      </Card>

      {/* SEARCH & FILTER */}
      <div
        ref={listTopRef}
        className="flex scroll-mt-4 flex-col justify-between gap-3 sm:flex-row sm:items-center"
      >
        <div>
          <h4 className="font-bold">Rincian Capaian Kabupaten</h4>
          <p className="mt-1 text-xs text-muted-foreground">
            Perbandingan realisasi, checklist, dan timeline setiap tahapan
            seluruh kontrak.
          </p>
        </div>

        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:min-w-55 sm:flex-1">
            {isTyping ? (
              <RefreshCw className="absolute left-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
            ) : (
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            )}

            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Cari Kantor Wilayah, kontrak, kabupaten..."
              className="h-10 pl-9"
            />
          </div>

          <Select
            value={statusFilter}
            onValueChange={(value) => setStatusFilter(value as StatusFilter)}
          >
            <SelectTrigger className="h-10 w-full sm:w-40">
              <SelectValue placeholder="Status Tahapan" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Filter Status">Filter Status</SelectItem>
              <SelectItem value="selesai">Selesai</SelectItem>
              <SelectItem value="belum">Belum Selesai</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={anggaranFilter}
            onValueChange={(value) =>
              setAnggaranFilter(value as AnggaranFilter)
            }
          >
            <SelectTrigger className="h-10 w-full sm:w-37.5">
              <SelectValue placeholder="Sumber Anggaran" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Filter Anggaran">Filter Anggaran</SelectItem>
              <SelectItem value="PHLN">PHLN</SelectItem>
              <SelectItem value="APBN">APBN</SelectItem>
              <SelectItem value="APBD">APBD</SelectItem>
            </SelectContent>
          </Select>

          <Select
            items={TIMELINE_FILTER_ITEMS}
            value={timelineFilter}
            onValueChange={(value) =>
              setTimelineFilter(value as TimelineFilter)
            }
          >
            <SelectTrigger className="h-10 w-full sm:w-40">
              <SelectValue placeholder="Status Timeline" />
            </SelectTrigger>
            <SelectContent>
              {TIMELINE_FILTER_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* TABLE */}
      <div
        className={cn(
          "w-full overflow-x-auto rounded-lg border bg-background transition-opacity",
          isTyping && "opacity-70",
        )}
      >
        <Table className="w-max min-w-full">
          <TableHeader>
            <TableRow className="bg-muted/70">
              <TableHead className="sticky left-0 z-30 min-w-14 border-r bg-muted text-center">
                No
              </TableHead>

              <TableHead className="min-w-52 border-r bg-muted">
                Kantor Wilayah
              </TableHead>

              <TableHead className="sticky left-14 z-30 min-w-52 border-r bg-muted">
                Kabupaten
              </TableHead>

              {stages.map((stage) => (
                <TableHead
                  key={stage.tahapan_kegiatan_id}
                  className="min-w-70 border-l text-center"
                >
                  <div className="whitespace-normal text-xs font-bold">
                    {stage.urutan}. {stage.nama_tahapan}
                  </div>

                  <div className="mt-1 text-[10px] font-normal text-muted-foreground">
                    Bobot {stage.bobot}%
                  </div>

                  {STAGE_POINT_IDS.has(stage.tahapan_kegiatan_id) && (
                    <Badge variant="secondary" className="mt-1 text-[9px]">
                      Capaian Titik
                    </Badge>
                  )}

                  {STAGE_POINT_IDS2.has(stage.tahapan_kegiatan_id) && (
                    <Badge variant="secondary" className="mt-1 text-[9px]">
                      Capaian Zona
                    </Badge>
                  )}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>

          <TableBody>
            {pagedContracts.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={stages.length + 3}
                  className="h-28 text-center text-muted-foreground"
                >
                  {contracts.length === 0
                    ? "Belum ada data kontrak."
                    : "Tidak ada data yang ditemukan."}
                </TableCell>
              </TableRow>
            ) : (
              pagedContracts.map((contract, index) => (
                <ContractGroup
                  key={contract.kanwilid}
                  contract={contract}
                  number={(currentPage - 1) * PAGE_SIZE + index + 1}
                  stages={stages}
                />
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* FOOTER + PAGINATION */}
      <div className="flex flex-col items-start justify-between gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center">
        <p>
          Menampilkan {formatNumber(totalFilteredRows)} berkas dari{" "}
          {formatNumber(summary.totalBerkas)} berkas. Total{" "}
          {formatNumber(filteredContracts.length)} kontrak.
        </p>

        {filteredContracts.length > PAGE_SIZE && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => goToPage(currentPage - 1)}
            >
              <ChevronLeft className="mr-1 size-3.5" />
              Sebelumnya
            </Button>

            <span className="tabular-nums">
              Halaman {currentPage} / {totalPages}
            </span>

            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => goToPage(currentPage + 1)}
            >
              Berikutnya
              <ChevronRight className="ml-1 size-3.5" />
            </Button>
          </div>
        )}
      </div>
      {/* KOMPONEN CETAK (portal ke <body>, hanya muncul saat mencetak) */}
      {isPrinting && (
        <PrintTable
          contracts={filteredContracts}
          stages={stages}
          onDone={handlePrintDone}
        />
      )}
    </div>
  );
}
