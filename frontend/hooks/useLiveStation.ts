"use client";

import { useEffect, useRef, useState } from "react";

const MAX_DELAY_MS = 15_000;

type StationSubscription = number | "all";

function liveUrl(stationId: StationSubscription): string {
  const base =
    process.env.NEXT_PUBLIC_WS_URL ||
    `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.hostname}:8000`;
  return `${base}/ws/live${stationId === "all" ? "" : `?station_id=${stationId}`}`;
}

/**
 * Subscribes to a station's live events and reconnects automatically with backoff.
 * `onChange` runs after each burst of events, and after every (re)connection so that
 * nothing missed while offline stays stale.
 */
export function useLiveStation(stationId: StationSubscription | null, onChange: () => void) {
  const [connectedTo, setConnectedTo] = useState<StationSubscription | null>(null);
  const callback = useRef(onChange);
  useEffect(() => {
    callback.current = onChange;
  });

  useEffect(() => {
    if (stationId === null) return;
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let debounce: ReturnType<typeof setTimeout> | undefined;
    let delay = 1000;
    let closed = false;

    const changed = () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => callback.current(), 250);
    };
    const connect = () => {
      socket = new WebSocket(liveUrl(stationId));
      socket.onopen = () => {
        delay = 1000;
        setConnectedTo(stationId);
        changed();
      };
      socket.onmessage = changed;
      socket.onclose = () => {
        if (closed) return;
        setConnectedTo(null);
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, MAX_DELAY_MS);
      };
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      clearTimeout(debounce);
      socket?.close();
    };
  }, [stationId]);

  return { connected: stationId !== null && connectedTo === stationId };
}
