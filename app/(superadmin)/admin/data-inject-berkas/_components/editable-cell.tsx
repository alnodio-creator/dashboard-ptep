"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";
import type { EditableColumn } from "@/lib/inject-berkas/columns";
import { cleanNumeric, type CellValue } from "@/lib/inject-berkas/mapping";

const baseClass =
  "h-7 w-full rounded-md border border-transparent bg-transparent px-1.5 text-xs outline-none transition-colors hover:border-input focus:border-ring focus:bg-background focus:ring-2 focus:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60";

const invalidClass =
  "border-destructive/60 bg-destructive/10 hover:border-destructive focus:border-destructive focus:ring-destructive/30";

/** Nilai sel → teks yang ditampilkan di input. */
function toInputText(value: CellValue, type: EditableColumn["type"]): string {
  if (value === null || value === undefined) return "";
  if (type === "date") {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return value.toISOString().slice(0, 10);
    }
    const s = String(value).trim();
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : "";
  }
  if (typeof value === "number") return Number.isNaN(value) ? "" : String(value);
  return String(value);
}

/** Teks input → nilai bertipe sesuai kolom. `undefined` = tidak valid. */
function parseInput(text: string, type: EditableColumn["type"]): CellValue | undefined {
  const t = text.trim();
  if (!t) return null;
  if (type === "number" || type === "zoning") {
    const n = cleanNumeric(t, NaN);
    return Number.isFinite(n) ? n : undefined;
  }
  if (type === "date") {
    const m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : undefined;
  }
  return t;
}

export default function EditableCell({
  column,
  value,
  invalid,
  disabled,
  suggestions,
  onCommit,
}: {
  column: EditableColumn;
  value: CellValue;
  invalid?: boolean;
  disabled?: boolean;
  suggestions?: string[];
  onCommit: (value: CellValue) => void;
}) {
  const listId = useId();
  const current = toInputText(value, column.type);
  const cls = cn(baseClass, invalid && invalidClass);

  if (column.type === "zoning") {
    return (
      <select
        className={cls}
        value={current}
        disabled={disabled}
        aria-label={column.label}
        onChange={(e) => onCommit(parseInput(e.target.value, "zoning") ?? null)}
      >
        <option value="">— pilih —</option>
        <option value="1">1 · Non pertanian</option>
        <option value="2">2 · Pertanian</option>
        {current && current !== "1" && current !== "2" ? (
          <option value={current}>{current} (tidak dikenali)</option>
        ) : null}
      </select>
    );
  }

  function commit(input: HTMLInputElement) {
    if (input.value === current) return;
    const parsed = parseInput(input.value, column.type);
    if (parsed === undefined) {
      input.value = current; // tipe tidak sesuai → kembalikan nilai lama
      return;
    }
    onCommit(parsed);
  }

  const hasList = column.type === "text" && suggestions && suggestions.length > 0;

  return (
    <>
      <input
        // key: input di-reset bila nilai berubah dari luar (mis. upload ulang)
        key={current}
        defaultValue={current}
        type={column.type === "date" ? "date" : "text"}
        inputMode={column.type === "number" ? "decimal" : undefined}
        className={cn(cls, column.type === "number" && "text-right tabular-nums")}
        disabled={disabled}
        aria-label={column.label}
        title={current}
        list={hasList ? listId : undefined}
        onBlur={(e) => commit(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            e.currentTarget.value = current;
            e.currentTarget.blur();
          }
        }}
      />
      {hasList ? (
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      ) : null}
    </>
  );
}
