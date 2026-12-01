"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import type { MonitoringTag } from "@/lib/monitoring/tags";

import { refreshMonitoring } from "../actions";

/**
 * Data Monitoring diambil (dan di-cache) di server. "Refresh" memanggil
 * Server Action yang membuang cache tag terkait lalu merender ulang
 * halaman. Tidak ada request API JSON dari browser.
 */
export function useServerRefresh(tag: MonitoringTag) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return {
    isPending,
    refresh: () =>
      startTransition(async () => {
        await refreshMonitoring(tag);
      }),
    navigate: (href: string) =>
      startTransition(() => router.push(href, { scroll: false })),
  };
}
