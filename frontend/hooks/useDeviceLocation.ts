"use client";

import { useState } from "react";
import { Capacitor } from "@capacitor/core";

export type DeviceLocation = { lat: number; lng: number; accuracy: number; obtainedAt: number };

const DENIED = "Location permission was denied. Use place search instead.";
const UNKNOWN = "Could not determine your location. Try again or search for a place.";

/** In the Android/iOS app: the native location permission and fix via @capacitor/geolocation. */
async function nativeLocation(): Promise<DeviceLocation> {
  const { Geolocation } = await import("@capacitor/geolocation");
  let permission = await Geolocation.checkPermissions();
  if (permission.location !== "granted") permission = await Geolocation.requestPermissions();
  if (permission.location !== "granted") throw new Error(DENIED);
  const position = await Geolocation.getCurrentPosition({
    enableHighAccuracy: true,
    timeout: 12000,
    maximumAge: 0,
  }).catch(() => {
    throw new Error(UNKNOWN);
  });
  return {
    lat: position.coords.latitude,
    lng: position.coords.longitude,
    accuracy: position.coords.accuracy,
    obtainedAt: position.timestamp,
  };
}

/**
 * The device's position, requested only when `locate` runs (a click), kept in component
 * state only: never stored, never put in the URL.
 */
export function useDeviceLocation() {
  const [location, setLocation] = useState<DeviceLocation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function locate() {
    setError("");
    if (Capacitor.isNativePlatform()) {
      setBusy(true);
      nativeLocation()
        .then(setLocation, (failure: Error) => setError(failure.message))
        .finally(() => setBusy(false));
      return;
    }
    if (!navigator.geolocation || !window.isSecureContext) {
      setError("Device location needs HTTPS or localhost. You can search for a place instead.");
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
          obtainedAt: position.timestamp,
        });
        setBusy(false);
      },
      (failure) => {
        setError(failure.code === 1 ? DENIED : UNKNOWN);
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }
  return { location, busy, error, locate, clear: () => setLocation(null) };
}
