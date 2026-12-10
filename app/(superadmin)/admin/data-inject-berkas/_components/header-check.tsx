"use client";

import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Columns3,
  Info,
  Lightbulb,
  ListChecks,
  TriangleAlert,
  WandSparkles,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  TEMPLATE_HEADERS,
  columnLetter,
  type HeaderAnalysis,
  type HeaderIssue,
} from "@/lib/inject-berkas/headers";

type Tone = "error" | "warning" | "info";

const TONE = {
  error: {
    box: "border-red-200 bg-red-50/70 dark:border-red-900 dark:bg-red-950/40",
    title: "text-red-700 dark:text-red-400",
    icon: CircleAlert,
  },
  warning: {
    box: "border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/40",
    title: "text-amber-700 dark:text-amber-400",
    icon: TriangleAlert,
  },
  info: {
    box: "border-sky-200 bg-sky-50/70 dark:border-sky-900 dark:bg-sky-950/40",
    title: "text-sky-700 dark:text-sky-400",
    icon: Info,
  },
} as const;

function toneOf(issue: HeaderIssue): Tone {
  if (issue.kind === "renamed" || issue.kind === "aliased") return "info";
  return issue.template.required ? "error" : "warning";
}

function Code({ children, tone }: { children: React.ReactNode; tone?: "bad" | "good" }) {
  return (
    <code
      className={cn(
        "rounded px-1 py-0.5 font-mono text-[11px]",
        tone === "bad" && "bg-red-100 text-red-800 line-through decoration-red-400/60 dark:bg-red-900/50 dark:text-red-200",
        tone === "good" && "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200",
        !tone && "bg-muted",
      )}
    >
      {children}
    </code>
  );
}

function IssueLine({
  issue,
  onApply,
}: {
  issue: HeaderIssue;
  onApply: (column: number, key: string) => void;
}) {
  const t = issue.template;
  const where =
    "column" in issue ? (
      <Badge variant="outline" className="font-mono">
        Kolom {columnLetter(issue.column)}
      </Badge>
    ) : null;

  if (issue.kind === "missing") {
    return (
      <li className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">Tidak ada</Badge>
          <span>
            Tambahkan kolom berjudul <Code tone="good">{t.header}</Code>
          </span>
        </div>
        <span className="text-xs text-muted-foreground">Jika tidak ada: {t.note}.</span>
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1.5">
        {where}
        <Code tone={issue.kind === "similar" ? "bad" : undefined}>{issue.found}</Code>
        <ArrowRight className="size-3.5 text-muted-foreground" />
        <Code tone="good">{t.header}</Code>
        {issue.kind === "similar" ? (
          <Button
            size="xs"
            variant="outline"
            className="ml-1"
            onClick={() => onApply(issue.column, t.key)}
          >
            <WandSparkles /> Pakai kolom ini
          </Button>
        ) : null}
      </div>
      <span className="text-xs text-muted-foreground">
        {issue.kind === "similar"
          ? `Judul mirip (${Math.round(issue.score * 100)}%) tapi tidak sama, jadi belum dibaca. Ganti judul kolom di Excel, atau klik "Pakai kolom ini". Jika tidak: ${t.note}.`
          : issue.kind === "renamed"
            ? "Beda penulisan spasi / tanda baca / huruf besar — otomatis dikenali. Sebaiknya samakan dengan template."
            : "Dipetakan manual."}
      </span>
    </li>
  );
}

export default function HeaderCheck({
  analysis,
  onApply,
  onApplyAll,
}: {
  analysis: HeaderAnalysis;
  onApply: (column: number, key: string) => void;
  onApplyAll: () => void;
}) {
  const groups: Record<Tone, HeaderIssue[]> = { error: [], warning: [], info: [] };
  analysis.issues.forEach((i) => groups[toneOf(i)].push(i));
  const similarCount = analysis.issues.filter((i) => i.kind === "similar").length;
  const found = TEMPLATE_HEADERS.length - groups.error.length - groups.warning.length;

  const titles: Record<Tone, string> = {
    error: "Kolom wajib bermasalah — baris tidak bisa diinject",
    warning: "Kolom opsional bermasalah — nilai default akan dipakai",
    info: "Kolom sudah dikenali (beda penulisan / dipetakan manual)",
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
          <ListChecks className="size-4" />
        </span>
        <div className="mr-auto">
          <p className="text-sm font-semibold">Pemeriksaan Kolom Excel</p>
          <p className="text-xs text-muted-foreground">
            {found} dari {TEMPLATE_HEADERS.length} kolom template ditemukan
            {analysis.extras.length
              ? ` · ${analysis.extras.length} kolom lain diabaikan`
              : ""}
          </p>
        </div>
        {similarCount > 1 ? (
          <Button size="sm" variant="outline" onClick={onApplyAll}>
            <WandSparkles /> Pakai semua saran ({similarCount})
          </Button>
        ) : null}
      </div>

      {groups.error.length === 0 && groups.warning.length === 0 ? (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-400">
          <CircleCheck className="size-4 shrink-0" />
          Semua kolom yang dibutuhkan sesuai format template.
        </div>
      ) : null}

      {(["error", "warning", "info"] as Tone[]).map((tone) => {
        const list = groups[tone];
        if (!list.length) return null;
        const Icon = TONE[tone].icon;
        return (
          <div key={tone} className={cn("rounded-lg border px-3 py-2.5 text-sm", TONE[tone].box)}>
            <p className={cn("mb-2 flex items-center gap-1.5 font-medium", TONE[tone].title)}>
              <Icon className="size-4" /> {titles[tone]} ({list.length})
            </p>
            <ul className="flex flex-col gap-2.5 pl-1">
              {list.map((issue) => (
                <IssueLine key={`${issue.kind}-${issue.template.key}`} issue={issue} onApply={onApply} />
              ))}
            </ul>
          </div>
        );
      })}

      <details className="group rounded-lg border px-3 py-2 text-sm">
        <summary className="flex cursor-pointer items-center gap-1.5 text-muted-foreground">
          <Lightbulb className="size-4 text-amber-500" />
          Format judul kolom yang benar (template)
        </summary>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {TEMPLATE_HEADERS.map((t) => (
            <span
              key={t.key}
              className={cn(
                "rounded-md border px-1.5 py-0.5 font-mono text-[11px]",
                t.required
                  ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
                  : "bg-muted/50",
              )}
              title={t.required ? "Wajib" : `Opsional — jika tidak ada: ${t.note}`}
            >
              {t.header}
              {t.required ? " *" : ""}
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          <span className="text-rose-600">*</span> wajib. Judul tidak peka huruf besar/kecil dan
          spasi berlebih.
        </p>
      </details>

      {analysis.extras.length ? (
        <details className="rounded-lg border px-3 py-2 text-sm">
          <summary className="flex cursor-pointer items-center gap-1.5 text-muted-foreground">
            <Columns3 className="size-4" />
            Kolom lain yang diabaikan ({analysis.extras.length})
          </summary>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {analysis.extras.map((e) => (
              <span key={e.column} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px]">
                <span className="font-mono text-muted-foreground">{columnLetter(e.column)}</span>{" "}
                {e.header}
              </span>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
