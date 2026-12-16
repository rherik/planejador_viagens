import type { GeoPlace } from "./trip-planning.ts";

/** Only explicit user-selected stops are saved, never the GPS origin/trail. */
export function restoreManualWaypoints(raw: string | null): GeoPlace[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    return parsed
      .filter((item): item is GeoPlace => {
        if (!item || typeof item !== "object") return false;
        const { label, lat, lon } = item as Partial<GeoPlace>;
        if (
          typeof label !== "string" ||
          !label.trim() ||
          label.length > 200 ||
          typeof lat !== "number" ||
          typeof lon !== "number" ||
          !Number.isFinite(lat) ||
          !Number.isFinite(lon) ||
          Math.abs(lat) > 90 ||
          Math.abs(lon) > 180
        )
          return false;
        const key = `${lat},${lon}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 8)
      .map(({ label, lat, lon }) => ({ label: label.trim(), lat, lon }));
  } catch {
    return [];
  }
}

export function serializeManualWaypoints(places: GeoPlace[]): string {
  return JSON.stringify(places.slice(0, 8).map(({ label, lat, lon }) => ({ label, lat, lon })));
}
