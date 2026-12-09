import { redirect } from "next/navigation";
import AdminDatabase from "./_components/admin";

export const metadata = {
  title: "Database Monitoring",
  description: "Perubahan Database",
};

export default function Admin() {
  redirect("/admin/monitoring-data");
}
