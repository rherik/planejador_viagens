import { useCallback, useEffect, useRef, useState } from "react";
import { resolveTripLocation } from "@/lib/route-service";
import type { GeoPlace } from "@/lib/trip-planning";

type Coordinates = { lat: number; lon: number };
function distanceKm(a: Coordinates, b: Coordinates) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
const fallbackLabel = ({ lat, lon }: Coordinates) => `Localização atual · ${lat.toFixed(5)}, ${lon.toFixed(5)}`;

/** Keep GPS only in memory. Geocoder names never replace precise GPS coordinates. */
export function useDeviceLocation(watch: boolean) {
  const [currentLocation, setCurrentLocation] = useState<GeoPlace | null>(null);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const latestCoordinates = useRef<Coordinates | null>(null);
  const lastReverse = useRef<{ coordinates: Coordinates; at: number; label: string | null } | null>(null);
  const requestId = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    const requests = requestId;
    mounted.current = true;
    return () => { mounted.current = false; ++requests.current; };
  }, []);

  const resolvePosition = useCallback(async (coordinates: Coordinates, force = false): Promise<GeoPlace> => {
    latestCoordinates.current = coordinates;
    const previous = lastReverse.current;
    const nearby = previous && distanceKm(previous.coordinates, coordinates) <= 2;
    const provisional = { ...coordinates, label: nearby && previous.label ? previous.label : fallbackLabel(coordinates) };
    setCurrentLocation(provisional);
    if (!force && nearby && Date.now() - previous.at < 60_000) return provisional;
    const id = ++requestId.current;
    lastReverse.current = { coordinates, at: Date.now(), label: nearby ? previous.label : null };
    try {
      const result = await resolveTripLocation({ data: coordinates });
      if (!mounted.current || id !== requestId.current) return provisional;
      const latest = latestCoordinates.current ?? coordinates;
      const label = result.ok && result.place.label.trim() ? result.place.label : fallbackLabel(latest);
      const resolved = { ...latest, label };
      lastReverse.current = { coordinates, at: Date.now(), label: result.ok ? label : null };
      setCurrentLocation(resolved);
      setLocationMessage(result.ok ? null : "Localidade indisponível; mostrando as coordenadas do GPS.");
      return resolved;
    } catch {
      if (mounted.current && id === requestId.current) setLocationMessage("Localidade indisponível; mostrando as coordenadas do GPS.");
      return provisional;
    }
  }, []);

  const requestDeviceLocation = useCallback(async (): Promise<GeoPlace | null> => {
    if (!navigator.geolocation) {
      setLocationMessage("Este navegador não oferece geolocalização. Pesquise a origem manualmente.");
      return null;
    }
    setLocationMessage("Solicitando localização e identificando a localidade…");
    return new Promise(resolve => navigator.geolocation.getCurrentPosition(
      position => { void resolvePosition({ lat: position.coords.latitude, lon: position.coords.longitude }, true).then(resolve); },
      error => {
        setLocationMessage(error.code === error.PERMISSION_DENIED ? "Permissão negada. Escolha uma cidade manualmente." : "Localização indisponível. Tente novamente ou escolha uma cidade manualmente.");
        resolve(null);
      },
      { enableHighAccuracy: false, maximumAge: 300_000, timeout: 15_000 },
    ));
  }, [resolvePosition]);

  useEffect(() => {
    if (!watch) return;
    if (!navigator.geolocation) {
      setLocationMessage("Este navegador não oferece geolocalização. Escolha a origem manualmente.");
      return;
    }
    const requests = requestId;
    const watchId = navigator.geolocation.watchPosition(
      position => { void resolvePosition({ lat: position.coords.latitude, lon: position.coords.longitude }); },
      error => setLocationMessage(error.code === error.PERMISSION_DENIED ? "Permissão de localização negada. Escolha uma origem manualmente." : "Não conseguimos atualizar o GPS. Confira o sinal ou escolha uma cidade manualmente."),
      { enableHighAccuracy: false, maximumAge: 300_000, timeout: 15_000 },
    );
    return () => { navigator.geolocation.clearWatch(watchId); ++requests.current; };
  }, [watch, resolvePosition]);

  const clearDeviceLocation = useCallback(() => {
    ++requestId.current;
    latestCoordinates.current = null;
    lastReverse.current = null;
    setCurrentLocation(null);
    setLocationMessage(null);
  }, []);
  return { currentLocation, locationMessage, requestDeviceLocation, clearDeviceLocation };
}
