import { useEffect, useRef, useState } from "react";
import type { Stop } from "@/data/route";

const color: Record<string, string> = {
  start: "#f3ecdf",
  arrive: "#3d6b4c",
  sleep: "#c4622d",
  fuel: "#d4a054",
  food: "#c4622d",
  caution: "#e07070",
};

function pinColor(stop: Stop) {
  if (stop.kinds.includes("sleep")) return color.sleep;
  if (stop.kinds.includes("caution") && stop.kinds.length === 1) return color.caution;
  if (stop.kinds.includes("arrive")) return color.arrive;
  if (stop.kinds.includes("start")) return color.start;
  if (stop.kinds.includes("fuel")) return color.fuel;
  return color.food;
}

export function TripMap({
  stops,
  activeId,
  onSelect,
}: {
  stops: Stop[];
  activeId: string;
  onSelect: (id: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    let dead = false;
    (async () => {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (dead || !host.current || mapRef.current) return;
      const map = L.map(host.current, { scrollWheelZoom: true, zoomControl: false });
      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 16,
      }).addTo(map);
      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
      setMapReady(true);
    })();
    return () => {
      dead = true;
    };
    // mount once
  }, []);

  useEffect(() => {
    let dead = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (dead || !mapReady || !mapRef.current || !layerRef.current) return;
      draw(L);
    })();
    return () => {
      dead = true;
    };

    function draw(L: typeof import("leaflet")) {
      const map = mapRef.current;
      const layer = layerRef.current;
      if (!map || !layer) return;
      layer.clearLayers();
      const latlngs = stops.map((s) => [s.lat, s.lng] as [number, number]);
      L.polyline(latlngs, { color: "#c4622d", weight: 4, opacity: 0.9 }).addTo(layer);
      stops.forEach((stop) => {
        const active = stop.id === activeId;
        const icon = L.divIcon({
          className: "",
          iconSize: [22, 22],
          iconAnchor: [11, 11],
          html: `<span style="display:block;width:18px;height:18px;border-radius:999px;background:${pinColor(stop)};border:2px solid ${active ? "#1c1915" : "#f3ecdf"};box-shadow:0 0 0 ${active ? "4px" : "0"} #c4622d"></span>`,
        });
        L.marker([stop.lat, stop.lng], { icon })
          .addTo(layer)
          .on("click", () => onSelect(stop.id));
      });
      if (latlngs.length) map.fitBounds(latlngs, { padding: [28, 28] });
    }
  }, [stops, activeId, onSelect, mapReady]);

  useEffect(() => {
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  return <div ref={host} className="h-full min-h-[320px] w-full bg-surface-2" />;
}
