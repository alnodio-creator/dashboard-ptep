/**
 * Konversi koordinat proyeksi Transverse Mercator (TM-3 / UTM) ke WGS84 lat/long.
 * Rumus invers Transverse Mercator (Snyder, USGS PP 1395) dengan ellipsoid WGS84.
 */

export type Projection =
  | { kind: "latlon" }
  | { kind: "tm3"; zone: string } // contoh "50.2"
  | { kind: "utm"; zone: number; south: boolean };

const A = 6378137;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);
const EP2 = E2 / (1 - E2);
const DEG = 180 / Math.PI;

/** Zona TM-3 Indonesia: 46.2 s.d. 54.1, masing-masing selebar 3°. */
export const TM3_ZONES = [
  "46.2",
  "47.1",
  "47.2",
  "48.1",
  "48.2",
  "49.1",
  "49.2",
  "50.1",
  "50.2",
  "51.1",
  "51.2",
  "52.1",
  "52.2",
  "53.1",
  "53.2",
  "54.1",
] as const;

export const UTM_ZONES = [46, 47, 48, 49, 50, 51, 52, 53, 54] as const;

function tm3CentralMeridian(zone: string) {
  const [z, sub] = zone.split(".").map(Number);
  const utmCm = 6 * z - 183;
  return sub === 1 ? utmCm - 1.5 : utmCm + 1.5;
}

function inverseTM(
  easting: number,
  northing: number,
  lon0Deg: number,
  k0: number,
  falseEasting: number,
  falseNorthing: number,
) {
  const x = easting - falseEasting;
  const y = northing - falseNorthing;

  const m = y / k0;
  const mu =
    m / (A * (1 - E2 / 4 - (3 * E2 * E2) / 64 - (5 * E2 * E2 * E2) / 256));
  const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));

  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);

  const sin1 = Math.sin(phi1);
  const cos1 = Math.cos(phi1);
  const tan1 = Math.tan(phi1);
  const c1 = EP2 * cos1 * cos1;
  const t1 = tan1 * tan1;
  const n1 = A / Math.sqrt(1 - E2 * sin1 * sin1);
  const r1 = (A * (1 - E2)) / Math.pow(1 - E2 * sin1 * sin1, 1.5);
  const d = x / (n1 * k0);

  const lat =
    phi1 -
    ((n1 * tan1) / r1) *
      ((d * d) / 2 -
        ((5 + 3 * t1 + 10 * c1 - 4 * c1 * c1 - 9 * EP2) * d ** 4) / 24 +
        ((61 + 90 * t1 + 298 * c1 + 45 * t1 * t1 - 252 * EP2 - 3 * c1 * c1) *
          d ** 6) /
          720);

  const lon =
    (d -
      ((1 + 2 * t1 + c1) * d ** 3) / 6 +
      ((5 - 2 * c1 + 28 * t1 - 3 * c1 * c1 + 8 * EP2 + 24 * t1 * t1) * d ** 5) /
        120) /
    cos1;

  return { lat: lat * DEG, lon: lon0Deg + lon * DEG };
}

export function looksLikeLatLon(x: number, y: number) {
  return Math.abs(x) <= 180 && Math.abs(y) <= 90;
}

/**
 * Ubah pasangan X/Y dari Excel menjadi lat/long.
 * Jika X/Y sudah berupa derajat (lat/long), nilai dipakai apa adanya.
 */
export function toLatLon(
  x: number,
  y: number,
  projection: Projection,
): { lat: number; lon: number } {
  if (projection.kind === "latlon" || looksLikeLatLon(x, y)) {
    return { lat: y, lon: x };
  }
  if (projection.kind === "tm3") {
    return inverseTM(
      x,
      y,
      tm3CentralMeridian(projection.zone),
      0.9999,
      200000,
      1500000,
    );
  }
  return inverseTM(
    x,
    y,
    6 * projection.zone - 183,
    0.9996,
    500000,
    projection.south ? 10000000 : 0,
  );
}
