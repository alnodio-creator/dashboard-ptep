import { getRealisasiKontrakIlaspp } from "@/lib/monitoring/sql/realisasi-kontrak";

import RealisasiKontrak from "../_components/realisasi-kontrak";

export default async function Page() {
  const contracts = await getRealisasiKontrakIlaspp();

  return (
    <main className="w-full min-w-0 max-w-full overflow-x-hidden">
      <RealisasiKontrak contracts={contracts} />
    </main>
  );
}
