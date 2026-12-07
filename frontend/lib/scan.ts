import { Capacitor } from "@capacitor/core";

/** Whether this device can scan a bay QR code (only the Android/iOS app can). */
export const canScan = () => Capacitor.isNativePlatform();

export class ScanError extends Error {}

/**
 * Opens the system QR scanner and returns the text of the code, or null when the driver
 * closes the scanner. On Android this is Google's code scanner, which needs no camera
 * permission; its module is downloaded by Play Services on first use.
 */
export async function scanBayCode(): Promise<string | null> {
  const { BarcodeFormat, BarcodeScanner } = await import("@capacitor-mlkit/barcode-scanning");
  if (Capacitor.getPlatform() === "android") {
    const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
    if (!available) {
      await BarcodeScanner.installGoogleBarcodeScannerModule().catch(() => undefined);
      throw new ScanError(
        "The QR scanner is still downloading. Try again in a moment, or check in without scanning.",
      );
    }
  }
  try {
    const { barcodes } = await BarcodeScanner.scan({ formats: [BarcodeFormat.QrCode] });
    return barcodes[0]?.rawValue ?? barcodes[0]?.displayValue ?? null;
  } catch (error) {
    if (/cancel/i.test((error as Error).message ?? "")) return null;
    throw new ScanError("The QR scanner could not start. Check in without scanning instead.");
  }
}
