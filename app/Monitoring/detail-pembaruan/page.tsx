import { getRealisasiKegiatan } from "@/lib/monitoring/sql/realisasi-kegiatan";
import type { JenisKegiatan } from "@/lib/monitoring/types";

import RealisasiKegiatan from "../_components/realisasi-kegiatan";

export default async function Page({
  searchParams,
}: PageProps<"/Monitoring/detail-pembaruan">) {
  const { jenis: jenisParam } = await searchParams;

  const jenis: JenisKegiatan =
    jenisParam === "pembuatan" ? "Pembuatan" : "Pembaruan";

  // Query dijalankan di server; browser hanya menerima HTML/RSC,
  // tidak ada request API JSON yang terlihat di tab Network.
  const contracts = await getRealisasiKegiatan(jenis);

  return (
    <main className="w-full min-w-0 max-w-full overflow-x-hidden">
      <RealisasiKegiatan jenis={jenis} contracts={contracts} />
    </main>
  );
}
