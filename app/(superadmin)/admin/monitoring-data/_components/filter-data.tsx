"use client";

import { Card, CardContent } from "@/components/ui/card";
import type { KantorOption } from "@/lib/monitoring/types";
import {
  BarChart3,
  CheckCircle2,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";

type Props = {
  kantorList: KantorOption[];
  selected: KantorOption | null;
  isPending: boolean;
  isRefreshing: boolean;
  totalSk: number;
  onSelect: (kantor: KantorOption) => void;
  onRefresh: () => void;
};

const MAX_RESULT = 50;

export function FilteringDataKota({
  kantorList,
  selected,
  isPending,
  isRefreshing,
  totalSk,
  onSelect,
  onRefresh,
}: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const list = words.length
      ? kantorList.filter((k) => {
          const nama = k.nama.toLowerCase();
          return words.every((w) => nama.includes(w));
        })
      : kantorList;
    return list.slice(0, MAX_RESULT);
  }, [kantorList, query]);

  const choose = (kantor: KantorOption) => {
    setOpen(false);
    setQuery("");
    if (kantor.kantorid !== selected?.kantorid) onSelect(kantor);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
      setOpen(true);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results[highlight]) choose(results[highlight]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${highlight}"]`)
      ?.scrollIntoView({ block: "nearest" });
  };

  return (
    <Card className="overflow-visible border-t-4 border-t-blue-500 bg-card shadow-sm">
      <CardContent className="p-5 lg:p-6">
        <div className="mb-6 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              <BarChart3 className="size-5" />
            </div>
            <div>
              <h3 className="text-base font-bold tracking-tight">Filter Data</h3>
              <p className="text-sm text-muted-foreground">
                Cari Kantor Pertanahan / Kabupaten / Kota
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Ambil ulang data terbaru dari database"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 cursor-pointer dark:bg-transparent dark:text-slate-200"
          >
            <RefreshCw className={`size-4 ${isRefreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="cari-kantor"
            className="flex items-center gap-2 text-sm font-semibold"
          >
            <MapPin className="size-4 text-blue-600" />
            Kantor Pertanahan
          </label>

          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id="cari-kantor"
              type="text"
              role="combobox"
              aria-expanded={open}
              aria-controls="daftar-kantor"
              autoComplete="off"
              value={query}
              placeholder={selected?.nama ?? "Ketik nama kantor / kabupaten / kota…"}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlight(0);
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
              onBlur={() => setOpen(false)}
              onKeyDown={onKeyDown}
              className="h-12 w-full rounded-md border border-slate-200 bg-slate-50 pl-11 pr-10 text-sm font-semibold text-slate-800 outline-none transition placeholder:font-medium placeholder:text-slate-500 hover:border-blue-300 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100 dark:bg-input/30 dark:text-slate-100"
            />
            {isPending ? (
              <Loader2 className="absolute right-4 top-1/2 size-4 -translate-y-1/2 animate-spin text-blue-600" />
            ) : (
              query && (
                <button
                  type="button"
                  aria-label="Hapus pencarian"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-slate-200"
                >
                  <X className="size-4" />
                </button>
              )
            )}

            {open && (
              <ul
                id="daftar-kantor"
                ref={listRef}
                role="listbox"
                className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-md border bg-popover p-1 shadow-lg"
              >
                {results.length === 0 ? (
                  <li className="px-3 py-6 text-center text-sm text-muted-foreground">
                    Kantor Pertanahan tidak ditemukan
                  </li>
                ) : (
                  results.map((k, i) => (
                    <li
                      key={k.kantorid}
                      data-index={i}
                      role="option"
                      aria-selected={k.kantorid === selected?.kantorid}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setHighlight(i)}
                      onClick={() => choose(k)}
                      className={`cursor-pointer rounded px-3 py-2 text-sm ${
                        i === highlight ? "bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-100" : ""
                      } ${k.kantorid === selected?.kantorid ? "font-bold" : "font-medium"}`}
                    >
                      {k.nama}
                    </li>
                  ))
                )}
                {results.length === MAX_RESULT && (
                  <li className="px-3 py-2 text-center text-xs text-muted-foreground">
                    Ketik lebih spesifik untuk mempersempit hasil
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-900 dark:bg-emerald-950/30">
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">
              <CheckCircle2 className="size-4" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Filter aktif</p>
              <p className="text-sm font-bold">{selected?.nama ?? "-"}</p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            <span className="font-bold text-foreground">{totalSk}</span> Nomor SK ·{" "}
            {kantorList.length} kantor tersedia
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
