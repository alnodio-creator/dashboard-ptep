import {
  getKantorNilaiTanah,
  getNilaiTanahPerSk,
} from "@/lib/monitoring/sql/nilai-tanah";
import type { KantorOption, NilaiTanahSkItem } from "@/lib/monitoring/types";
import MonitoringData from "./_components/monitoring-data";

export const metadata = {
  title: "Monitoring Data ZNT",
  description: "Monitoring total nilai tanah per Nomor SK",
};

const DEFAULT_KANTOR = "Kantor Pertanahan Kota Administrasi Jakarta Selatan";

export default async function MonitoringDataPage({
  searchParams,
}: {
  searchParams: Promise<{ kantor?: string }>;
}) {
  const { kantor } = await searchParams;

  let errorMessage: string | null = null;
  let kantorList: KantorOption[] = [];
  let rows: NilaiTanahSkItem[] = [];

  try {
    kantorList = await getKantorNilaiTanah();
  } catch (err) {
    console.error("Gagal memuat daftar kantor", err);
    errorMessage = "Gagal memuat daftar Kantor Pertanahan dari database.";
  }

  const selected =
    kantorList.find((k) => k.kantorid === kantor) ??
    kantorList.find((k) => k.nama === DEFAULT_KANTOR) ??
    kantorList[0] ??
    null;

  if (selected) {
    try {
      rows = await getNilaiTanahPerSk(selected.kantorid);
    } catch (err) {
      console.error("Gagal memuat data nilai tanah", err);
      errorMessage = "Gagal memuat data nilai tanah dari database.";
    }
  }

  return (
    <div className="flex-1 w-full h-full p-4 md:p-6 overflow-y-auto">
      <MonitoringData
        key={selected?.kantorid ?? "none"}
        kantorList={kantorList}
        selected={selected}
        rows={rows}
        errorMessage={errorMessage}
      />
    </div>
  );
}
