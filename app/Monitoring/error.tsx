"use client";

import { useEffect } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function MonitoringError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-62.5 w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-6">
      <AlertCircle className="size-9 text-red-500" />

      <div className="text-center">
        <p className="font-semibold">Gagal mengambil data monitoring</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Terjadi kesalahan saat mengambil data
          {error.digest ? ` (kode: ${error.digest})` : ""}.
        </p>
      </div>

      <Button variant="outline" size="sm" onClick={() => retry()}>
        <RefreshCw className="mr-2 size-3.5" />
        Coba Lagi
      </Button>
    </div>
  );
}
