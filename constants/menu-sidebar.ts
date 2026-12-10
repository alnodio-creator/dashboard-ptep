import {
  Dices,
  ClipboardList,
  FileChartColumn,
  FileChartPie,
  UserStar,
  ShieldUser,
  DatabaseZap,
} from "lucide-react";

export const basePath =
  process.env.NEXT_PUBLIC_BASE_PATH ?? "/sipenta/tatausaha-dashboard";

export const SIDEBAR_DASHBOARD = [
  // {
  //   title: "Admin Database",
  //   path: "/admin",
  //   icon: UserStar,
  // },
  // {
  //   title: "Data Analisis",
  //   path: "/admin/database-monitoring",
  //   icon: FileChartColumn,
  // },
  {
    title: "Monitoring Peta Zona Nilai Tanah",
    path: "/admin/monitoring-data",
    icon: Dices,
  },
  {
    title: "Inject Data Berkas",
    path: "/admin/data-inject-berkas",
    icon: DatabaseZap,
  },
  // {
  //   title: "Monitoring Dashboard",
  //   path: "/admin/monitoring-dashboard",
  //   icon: FileChartPie,
  // },
];

/** Menu khusus role superadmin */
export const SIDEBAR_SUPERADMIN = [
  {
    title: "Administrator",
    path: "/admin/administrator",
    icon: ShieldUser,
  },
];

export const SelectedGunalahan = [{ comersial: {} }];

export const SIDEBAR_MONITORING = [
  {
    title: "Monitoring Pembaruan Peta Nilai Tanah",
    path: "/Monitoring/detail-pembaruan",
    icon: FileChartColumn,
  },
  // {
  //   title: "Rekap Tahapan",
  //   path: "/Monitoring/rekap-tahapan",
  //   icon: Dices,
  // },
  {
    title: "Monitoring ILASPP",
    path: "/Monitoring/detail-persentase-perusahaan",
    icon: ClipboardList,
  },
  {
    title: "Progress Survey Titik Sample ILASPP 2026",
    path: "/Monitoring/Progres-ilaspp",
    icon: FileChartPie,
  },
];
