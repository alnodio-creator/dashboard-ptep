import "server-only";

/**
 * Ubah hasil `$queryRaw` menjadi objek polos agar bisa dikirim
 * sebagai props ke Client Component:
 * - BigInt  -> number
 * - Decimal -> string (via toJSON)
 * - Date    -> ISO string
 */
export function toPlain<T>(data: unknown): T {
  return JSON.parse(
    JSON.stringify(data, (_key, value) =>
      typeof value === "bigint" ? Number(value) : value,
    ),
  ) as T;
}
