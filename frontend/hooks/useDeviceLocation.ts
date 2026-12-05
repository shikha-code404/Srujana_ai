"use client";

import { useState } from "react";

export type DeviceLocation = { lat: number; lng: number; accuracy: number; obtainedAt: number };

export function useDeviceLocation() {
  const [location, setLocation] = useState<DeviceLocation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function locate() {
    setError("");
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
        setError(
          failure.code === 1
            ? "Location permission was denied. Use place search instead."
            : "Could not determine your location. Try again or search for a place.",
        );
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }
  return { location, busy, error, locate, clear: () => setLocation(null) };
}
