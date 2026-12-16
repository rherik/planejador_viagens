import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import type { GeoPlace } from "@/lib/trip-planning";

type RouteGeometryPoint = { lat: number; lon: number };
type RouteMapProps = {
  origin: GeoPlace | null;
  destination: GeoPlace | null;
  waypoints: GeoPlace[];
  geometry: RouteGeometryPoint[] | null;
};

function MapCanvas({
  origin,
  destination,
  waypoints,
  geometry,
  fullscreen,
}: RouteMapProps & { fullscreen: boolean }) {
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
      const routePoints =
        geometry?.map((point) => [point.lat, point.lon] as [number, number]) ?? [];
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
        marker.bindTooltip(tooltip, {
          direction: "top",
          offset: [0, -8],
          permanent: label !== "Parada",
          className: "trip-place-label",
        });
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
    if (!mapReady || !host.current || !mapRef.current) return;
    const map = mapRef.current;
    let frame = 0;
    const resize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => map.invalidateSize());
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host.current);
    window.addEventListener("resize", resize);
    resize();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [mapReady]);

  useEffect(() => {
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  return (
    <div
      ref={host}
      className={`relative z-0 isolate h-full w-full bg-surface-2 ${fullscreen ? "min-h-0" : "min-h-[320px]"}`}
      aria-label={`Mapa da rota. Origem: ${origin?.label ?? "não definida"}. Destino: ${destination?.label ?? "não definido"}.`}
    />
  );
}

export function TripRouteMap(props: RouteMapProps) {
  const [fullscreen, setFullscreen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const overlay = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!fullscreen) return;
    const returnFocusTo = opener.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        overlay.current?.contains(document.activeElement)
      ) {
        event.preventDefault();
        setFullscreen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (returnFocusTo?.isConnected) returnFocusTo.focus();
    };
  }, [fullscreen]);

  const containFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const controls = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
    ).filter((control) => control.getClientRects().length > 0);
    if (!controls.length) return;
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="relative h-full w-full">
      {fullscreen ? null : <MapCanvas {...props} fullscreen={false} />}
      <button
        ref={opener}
        type="button"
        hidden={fullscreen}
        onClick={() => setFullscreen(true)}
        className="absolute right-3 top-16 z-10 rounded-lg border border-line bg-bg px-3 py-2 text-sm font-semibold text-fg shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        aria-label="Ver mapa em tela cheia"
      >
        Ver mapa em tela cheia
      </button>
      {fullscreen && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={overlay}
              onKeyDown={containFocus}
              className="fixed inset-0 z-40 bg-surface-2"
              role="dialog"
              aria-modal="true"
              aria-label="Mapa da rota em tela cheia"
            >
              <div className="relative h-full w-full">
                <MapCanvas {...props} fullscreen />
                <button
                  ref={closeButton}
                  type="button"
                  onClick={() => setFullscreen(false)}
                  className="absolute right-3 top-3 z-10 rounded-lg border border-line bg-bg px-3 py-2 text-sm font-semibold text-fg shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  Sair da tela cheia
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
