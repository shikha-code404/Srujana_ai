import { Capacitor } from "@capacitor/core";
import { isMobileBuild } from "@/lib/target";

/**
 * The mobile app's access token. On a device it lives in the Android Keystore / iOS Keychain
 * through the secure storage plugin. Never in localStorage: the plugin's browser fallback uses
 * localStorage, so outside a native app the token is only kept in memory.
 * The web build never uses this; it keeps the token in an httpOnly cookie.
 */
const KEY = "evc_token";
let cached: string | null | undefined;

const native = () => isMobileBuild && Capacitor.isNativePlatform();

async function storage() {
  return (await import("capacitor-secure-storage-plugin")).SecureStoragePlugin;
}

export async function getToken(): Promise<string | null> {
  if (!isMobileBuild) return null;
  if (cached !== undefined) return cached;
  if (!native()) return (cached = null);
  try {
    cached = (await (await storage()).get({ key: KEY })).value || null;
  } catch {
    cached = null; // the plugin rejects when nothing is stored
  }
  return cached;
}

export async function setToken(token: string): Promise<void> {
  cached = token;
  if (native()) await (await storage()).set({ key: KEY, value: token });
}

export async function clearToken(): Promise<void> {
  cached = null;
  if (!native()) return;
  try {
    await (await storage()).remove({ key: KEY });
  } catch {
    // Nothing stored.
  }
}
