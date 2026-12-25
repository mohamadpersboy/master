// Iran has had no daylight saving time since 2022, so the offset is fixed.
export const TEHRAN_OFFSET_SECONDS = 3.5 * 60 * 60;

/** "2026-12-25 08:14" in Tehran time, from a Unix time in seconds. */
export function formatTehranTime(time) {
  return new Date((time + TEHRAN_OFFSET_SECONDS) * 1000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
}
