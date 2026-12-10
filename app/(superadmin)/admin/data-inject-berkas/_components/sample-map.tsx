"use client";

import { useEffect, useRef, useState } from "react";
import {
  FullscreenControl,
  LngLatBounds,
  Map,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { FeatureCollection, Point } from "geojson";

import { basePath } from "@/constants/menu-sidebar";
import { cn } from "@/lib/utils";

setWorkerUrl(`${basePath}/maplibre/maplibre-gl-worker.mjs`);

export type MapPointState = "ready" | "invalid" | "success" | "failed";

export type MapPoint = {
  excelRow: number;
  lat: number;
  lon: number;
  label: string;
  jenis: "pertanian" | "nonpertanian" | null;
  state: MapPointState;
  alamat: string;
};

export const POINT_COLORS = {
  pertanian: "#16a34a",
  nonpertanian: "#2563eb",
  invalid: "#dc2626",
  success: "#0d9488",
  failed: "#f97316",
} as const;

function pointColor(p: MapPoint) {
  if (p.state === "invalid") return POINT_COLORS.invalid;
  if (p.state === "success") return POINT_COLORS.success;
  if (p.state === "failed") return POINT_COLORS.failed;
  return p.jenis === "pertanian" ? POINT_COLORS.pertanian : POINT_COLORS.nonpertanian;
}

function toGeoJSON(points: MapPoint[], activeRow: number | null): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: points.map((p) => ({
      type: "Feature",
      id: p.excelRow,
      geometry: { type: "Point", coordinates: [p.lon, p.lat] },
      properties: {
        excelRow: p.excelRow,
        label: p.label,
        color: pointColor(p),
        active: p.excelRow === activeRow ? 1 : 0,
      },
    })),
  };
}

const STATE_LABEL: Record<MapPointState, string> = {
  ready: "Siap",
  invalid: "Tidak siap",
  success: "Berhasil",
  failed: "Gagal",
};

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export default function SampleMap({
  points,
  activeRow,
  fitKey,
  onSelect,
}: {
  points: MapPoint[];
  activeRow: number | null;
  /** Peta di-zoom ulang ke semua titik setiap nilai ini berubah. */
  fitKey: string;
  onSelect: (excelRow: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [satellite, setSatellite] = useState(false);

  // Callback & data terbaru untuk handler event peta
  const onSelectRef = useRef(onSelect);
  const pointsRef = useRef(points);
  useEffect(() => {
    onSelectRef.current = onSelect;
    pointsRef.current = points;
  });

  /* Inisialisasi peta sekali */
  useEffect(() => {
    if (!containerRef.current) return;
    const map = new Map({
      container: containerRef.current,
      style: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
      center: [118, -2],
      zoom: 4,
      // atribusi ringkas (ikon ⓘ) agar tidak menumpuk legenda
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    popupRef.current = new Popup({ closeButton: true, maxWidth: "280px", offset: 10 });

    map.addControl(new NavigationControl(), "top-right");
    map.addControl(new FullscreenControl(), "top-right");

    map.on("load", () => {
      map.addSource("satelit", {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: "Imagery © Esri",
      });
      map.addLayer({
        id: "satelit",
        type: "raster",
        source: "satelit",
        layout: { visibility: "none" },
      });

      map.addSource("titik", {
        type: "geojson",
        data: toGeoJSON([], null),
      });
      map.addLayer({
        id: "titik-halo",
        type: "circle",
        source: "titik",
        filter: ["==", ["get", "active"], 1],
        paint: {
          "circle-radius": 14,
          "circle-color": "#facc15",
          "circle-opacity": 0.45,
        },
      });
      map.addLayer({
        id: "titik",
        type: "circle",
        source: "titik",
        paint: {
          "circle-radius": ["case", ["==", ["get", "active"], 1], 8, 6],
          "circle-color": ["get", "color"],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
        },
      });
      map.addLayer({
        id: "titik-label",
        type: "symbol",
        source: "titik",
        minzoom: 12,
        layout: {
          "text-field": ["get", "label"],
          "text-size": 11,
          "text-offset": [0, 1.3],
          "text-anchor": "top",
          "text-font": ["Montserrat SemiBold", "Open Sans Semibold"],
        },
        paint: {
          "text-color": "#111827",
          "text-halo-color": "#ffffff",
          "text-halo-width": 1.5,
        },
      });

      map.on("click", "titik", (e: MapLayerMouseEvent) => {
        const row = Number(e.features?.[0]?.properties?.excelRow);
        if (Number.isFinite(row)) onSelectRef.current(row);
      });
      map.on("mouseenter", "titik", () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", "titik", () => (map.getCanvas().style.cursor = ""));

      setLoaded(true);
    });

    return () => {
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  /* Perbarui data titik */
  useEffect(() => {
    const map = mapRef.current;
    if (!loaded || !map) return;
    (map.getSource("titik") as GeoJSONSource | undefined)?.setData(
      toGeoJSON(points, activeRow),
    );
  }, [loaded, points, activeRow]);

  /* Zoom ke semua titik saat file / proyeksi berubah */
  useEffect(() => {
    const map = mapRef.current;
    const pts = pointsRef.current;
    if (!loaded || !map || !pts.length) return;
    const bounds = new LngLatBounds();
    pts.forEach((p) => bounds.extend([p.lon, p.lat]));
    map.fitBounds(bounds, { padding: 60, maxZoom: 16, duration: 600 });
  }, [loaded, fitKey]);

  /* Titik aktif: terbang ke sana + popup */
  useEffect(() => {
    const map = mapRef.current;
    const popup = popupRef.current;
    if (!loaded || !map || !popup) return;
    const p = pointsRef.current.find((x) => x.excelRow === activeRow);
    if (!p) {
      popup.remove();
      return;
    }
    map.easeTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 15), duration: 500 });
    popup
      .setLngLat([p.lon, p.lat])
      .setHTML(
        `<div style="font-size:12px;line-height:1.4">
          <div style="font-weight:600">Baris ${p.excelRow} · Sampel ${escapeHtml(p.label)}</div>
          <div>${escapeHtml(p.alamat)}</div>
          <div style="color:#6b7280">${p.jenis === "pertanian" ? "Pertanian" : p.jenis === "nonpertanian" ? "Non pertanian" : "-"} · ${STATE_LABEL[p.state]}</div>
          <div style="color:#6b7280;font-family:monospace">${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}</div>
        </div>`,
      )
      .addTo(map);
  }, [loaded, activeRow]);

  /* Basemap satelit */
  useEffect(() => {
    const map = mapRef.current;
    if (!loaded || !map) return;
    map.setLayoutProperty("satelit", "visibility", satellite ? "visible" : "none");
  }, [loaded, satellite]);

  return (
    <div className="relative h-[420px] w-full overflow-hidden rounded-lg border">
      <div ref={containerRef} className="h-full w-full" />

      <div className="absolute left-2 top-2 flex overflow-hidden rounded-md border bg-background text-xs shadow-sm">
        {[
          { v: false, l: "Peta" },
          { v: true, l: "Satelit" },
        ].map((o) => (
          <button
            key={o.l}
            type="button"
            onClick={() => setSatellite(o.v)}
            className={cn(
              "px-2.5 py-1",
              satellite === o.v ? "bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
          >
            {o.l}
          </button>
        ))}
      </div>

      <div className="absolute left-2 top-11 flex max-w-[calc(100%-4rem)] flex-wrap gap-x-3 gap-y-1 rounded-md border bg-background/90 px-2.5 py-1.5 text-xs shadow-sm">
        <Legend color={POINT_COLORS.pertanian} label="Pertanian" />
        <Legend color={POINT_COLORS.nonpertanian} label="Non pertanian" />
        <Legend color={POINT_COLORS.invalid} label="Tidak siap" />
        <Legend color={POINT_COLORS.success} label="Berhasil" />
        <Legend color={POINT_COLORS.failed} label="Gagal" />
      </div>

      {!points.length ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
          Belum ada titik dengan koordinat valid
        </div>
      ) : null}
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="size-2.5 rounded-full ring-2 ring-white" style={{ background: color }} />
      {label}
    </span>
  );
}
