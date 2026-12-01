// Helper capaian zona Tahap 5 (tahapan_kegiatan_id 4, 11, 18, 26).
// Murni (tanpa server-only), aman dipakai di Client Component.

import type { SumberDataZona, Tahapan } from "@/lib/monitoring/types";

function toNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export type ZonaCapaian = {
  sumber: SumberDataZona | null;
  sesuai: number;
  jumlah: number;
};

/**
 * - "Data Progress Zona": (zona_progress_std_sesuai + zona_progress_std_khusus) / jumlah_zona_progress
 * - "Data Final Zona" (dan fallback bila sumber tidak ada): std_sesuai / jumlah_zona
 */
export function getZonaCapaian(stage: Tahapan): ZonaCapaian {
  const sumber = stage.sumber_data_zona ?? null;

  if (sumber === "Data Progress Zona") {
    return {
      sumber,
      sesuai:
        toNumber(stage.zona_progress_std_sesuai) +
        toNumber(stage.zona_progress_std_khusus),
      jumlah: toNumber(stage.jumlah_zona_progress),
    };
  }

  return {
    sumber,
    sesuai: toNumber(stage.std_sesuai),
    jumlah: toNumber(stage.jumlah_zona),
  };
}
