"use server";

import { refresh, revalidateTag } from "next/cache";

import { isMonitoringTag } from "@/lib/monitoring/tags";

/**
 * Dipanggil tombol "Refresh": buang cache data monitoring untuk tag yang
 * diminta, lalu render ulang halaman sehingga query langsung mengambil
 * data terbaru dari database.
 */
export async function refreshMonitoring(tag: string) {
  // Server Action bisa dipanggil siapa saja, jadi validasi input-nya.
  if (!isMonitoringTag(tag)) {
    throw new Error("Tag monitoring tidak valid");
  }

  // expire: 0 → cache langsung kedaluwarsa, render berikutnya menunggu
  // data baru (bukan menampilkan data lama).
  revalidateTag(tag, { expire: 0 });
  refresh();
}
