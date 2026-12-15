import { useEffect, useRef, useState } from "react";
import type { GeoPlace } from "@/lib/trip-planning";

type RouteGeometryPoint = { lat: number; lon: number };

export function TripRouteMap({
  origin,
  destination,
  waypoints,
  geometry,
}: {
  origin: GeoPlace | null;
  destination: GeoPlace | null;
  waypoints: GeoPlace[];
  geometry: RouteGeometryPoint[] | null;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    let disposed = false;
    void (async () => {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (disposed || !host.current || mapRef.current) return;
      const map = L.map(host.current, { scrollWheelZoom: false, zoomControl: false });
      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 16,
      }).addTo(map);
      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
      setMapReady(true);
    })();
    return () => {
      disposed = true;
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    void (async () => {
      const L = (await import("leaflet")).default;
      const map = mapRef.current;
      const layer = layerRef.current;
      if (disposed || !mapReady || !map || !layer) return;
      layer.clearLayers();
      const routePoints = geometry?.map((point) => [point.lat, point.lon] as [number, number]) ?? [];
      if (routePoints.length > 1) {
        L.polyline(routePoints, { color: "#c4622d", weight: 4, opacity: 0.9 }).addTo(layer);
      }
      const places = [
        ...(origin ? [{ place: origin, color: "#3d6b4c", label: "Origem" }] : []),
        ...waypoints.map((place) => ({ place, color: "#d4a054", label: "Parada" })),
        ...(destination ? [{ place: destination, color: "#c4622d", label: "Destino" }] : []),
      ];
      const bounds: [number, number][] = routePoints.length
        ? routePoints
        : places.map(({ place }) => [place.lat, place.lon]);
      places.forEach(({ place, color, label }) => {
        const marker = L.circleMarker([place.lat, place.lon], {
          radius: label === "Origem" || label === "Destino" ? 8 : 6,
          color: "#1c1915",
          weight: 2,
          fillColor: color,
          fillOpacity: 1,
        }).addTo(layer);
        const tooltip = document.createElement("span");
        tooltip.textContent = `${label}: ${place.label}`;
        marker.bindTooltip(tooltip, { direction: "top", offset: [0, -8], permanent: label !== "Parada", className: "trip-place-label" });
      });
      if (bounds.length > 1) {
        map.fitBounds(L.latLngBounds(bounds), { padding: [28, 28], maxZoom: 9 });
      } else if (bounds.length === 1) {
        map.setView(bounds[0], 8);
      } else {
        map.setView([-23.5, -46.6], 4);
      }
    })();
    return () => {
      disposed = true;
    };
  }, [origin, destination, waypoints, geometry, mapReady]);

  useEffect(() => {
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  return (
    <div
      ref={host}
      className="relative z-0 isolate h-full min-h-[320px] w-full bg-surface-2"
      aria-label={`Mapa da rota. Origem: ${origin?.label ?? "não definida"}. Destino: ${destination?.label ?? "não definido"}.`}
    />
  );
}
