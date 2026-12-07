import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Instrument_Serif } from "next/font/google";
import MobileRuntime from "@/components/mobile/MobileRuntime";
import { isMobileBuild } from "@/lib/target";
import "./globals.css";

const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "EVConnect · Pune–Mumbai Pilot",
  description:
    "Find and book corridor EV chargers or operate stations and plan infrastructure across Pune and the Pune–Mumbai Expressway.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${instrumentSans.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background text-[15px] leading-relaxed text-foreground">
        {isMobileBuild && <MobileRuntime />}
        {children}
      </body>
    </html>
  );
}
