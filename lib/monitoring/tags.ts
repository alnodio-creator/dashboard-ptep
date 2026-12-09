// Tag cache data Monitoring. Tanpa "server-only" supaya Client Component
// bisa menyebut tag mana yang di-refresh (lihat app/Monitoring/actions.ts).

export const MONITORING_TAGS = {
  realisasiKegiatan: "monitoring:realisasi-kegiatan",
  realisasiKontrak: "monitoring:realisasi-kontrak",
  progressIlaspp: "monitoring:progress-ilaspp",
  nilaiTanah: "monitoring:nilai-tanah",
} as const;

export type MonitoringTag =
  (typeof MONITORING_TAGS)[keyof typeof MONITORING_TAGS];

const ALL_TAGS: readonly string[] = Object.values(MONITORING_TAGS);

export function isMonitoringTag(value: unknown): value is MonitoringTag {
  return typeof value === "string" && ALL_TAGS.includes(value);
}
