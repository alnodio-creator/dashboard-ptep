import "server-only";

import { unstable_cache } from "next/cache";

import type { MonitoringTag } from "@/lib/monitoring/tags";

export { MONITORING_TAGS } from "@/lib/monitoring/tags";

/**
 * Cache data Monitoring (hanya berjalan di server).
 *
 * - Render halaman memakai hasil query ter-cache selama REVALIDATE detik,
 *   jadi query berat tidak dijalankan ulang untuk setiap pengunjung.
 * - Tombol "Refresh" memanggil Server Action `refreshMonitoring`
 *   (app/Monitoring/actions.ts) yang membuang cache tag terkait sehingga
 *   render berikutnya langsung mengambil data terbaru dari database.
 */
export const MONITORING_REVALIDATE = 120;

/**
 * Bungkus fungsi query dengan `unstable_cache`. Argumen fungsi otomatis
 * menjadi bagian dari cache key (mis. jenis kegiatan).
 */
export function cachedQuery<A extends unknown[], R>(
  tag: MonitoringTag,
  fn: (...args: A) => Promise<R>,
  options: { revalidate?: number; key?: string } = {},
) {
  return unstable_cache(fn, options.key ? [tag, options.key] : [tag], {
    revalidate: options.revalidate ?? MONITORING_REVALIDATE,
    tags: ["monitoring", tag],
  });
}
