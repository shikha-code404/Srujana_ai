import Link from "next/link";
import { ArrowRight, Clock, Compass, Zap } from "lucide-react";
import BackendStatus from "@/components/BackendStatus";
import HomeDriverPreview from "@/components/HomeDriverPreview";
import MobileLaunch from "@/components/mobile/MobileLaunch";
import { isMobileBuild } from "@/lib/target";

const CORRIDOR_STOPS = [
  { name: "Pune", km: "0 km", role: "Start" },
  { name: "Talegaon", km: "34 km", role: "Hub" },
  { name: "Lonavala", km: "65 km", role: "Midway" },
  { name: "Khalapur", km: "90 km", role: "Rest stop" },
  { name: "Panvel", km: "120 km", role: "Mumbai gate" },
];

export default function Home() {
  // The app starts on a launch screen that wakes the backend, then opens the driver area.
  if (isMobileBuild) return <MobileLaunch />;
  return (
    <div className="min-h-dvh bg-[#F4F0E7] text-[#252925]">
      <div className="mx-auto flex w-full max-w-6xl flex-col px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
        {/* Compact Header with Single Wordmark & Single Sign-in Link */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8D0C0] pb-3.5">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none"
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#1E2C26] text-[#FAF7EE]">
              <Zap className="size-4" aria-hidden />
            </span>
            <span className="font-heading text-lg font-bold tracking-tight text-[#252925]">
              EVConnect
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <BackendStatus />
            <Link
              href="/login"
              className="inline-flex min-h-9 items-center rounded-lg border border-[#D8D0C0] bg-[#FFFCF6] px-3.5 text-sm font-semibold text-[#252925] transition hover:bg-[#EAE3D3] focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none"
            >
              Sign in
            </Link>
          </div>
        </header>

        {/* Hero Headline + Pune–Mumbai Road Atlas Route Illustration */}
        <section className="grid gap-6 py-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-center lg:gap-10 lg:py-8">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#A13E22]">
              Pune–Mumbai Expressway Pilot · NH 48
            </p>
            <h1 className="font-editorial text-4xl leading-[1.06] font-normal tracking-tight text-[#252925] sm:text-5xl lg:text-[56px]">
              One charging network from Pune city to Panvel.
            </h1>
            <p className="max-w-xl text-[15px] leading-relaxed text-[#5C6158]">
              Find compatible scooter and car chargers around Pune, reserve a bay, and see how
              station operators and planners respond when demand exceeds capacity.
            </p>
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#A13E22] px-4 text-sm font-semibold text-white hover:bg-[#88331B]"
            >
              Try the demo <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>

          {/* Editorial Corridor Route Illustration */}
          <figure
            aria-label="Pune to Mumbai corridor route"
            className="rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-4 sm:p-5"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-[#5C6158]">
              <span>Expressway wayfinding</span>
              <span className="tabular-nums text-[#252925]">120 km corridor</span>
            </div>

            <div className="mt-4">
              <div className="relative flex items-start justify-between gap-1">
                <span
                  aria-hidden
                  className="absolute top-[7px] right-4 left-4 h-0.5 bg-[#D8D0C0]"
                />
                <span aria-hidden className="absolute top-[7px] left-4 h-0.5 w-1/2 bg-[#A13E22]" />
                {CORRIDOR_STOPS.map((stop, idx) => (
                  <div
                    key={stop.name}
                    className="relative z-10 flex flex-1 flex-col items-center text-center"
                  >
                    <span
                      aria-hidden
                      className={`size-3.5 rounded-full border-2 ${
                        idx <= 2 ? "border-[#A13E22] bg-[#FAF0E1]" : "border-[#1E2C26] bg-[#FFFCF6]"
                      }`}
                    />
                    <span className="mt-2 text-xs font-bold text-[#252925] sm:text-[13px]">
                      {stop.name}
                    </span>
                    <span className="text-[11px] text-[#5C6158] tabular-nums">{stop.km}</span>
                  </div>
                ))}
              </div>
            </div>
          </figure>
        </section>

        {/* Two Clear Product Entrances: Drivers (Light Map-Led) & Operators (Dark Pine) */}
        <section aria-label="Product entrances" className="grid gap-5 pb-6 md:grid-cols-2 lg:gap-6">
          {/* For Drivers — Light Map-Led Card */}
          <article className="flex flex-col justify-between gap-5 rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-5 sm:p-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full border border-[#A5CEB9] bg-[#E3EFE8] px-2.5 py-0.5 text-xs font-semibold text-[#134D32]">
                  For drivers
                </span>
                <span className="text-xs font-medium text-[#5C6158]">Mobile &amp; map-first</span>
              </div>

              <div>
                <h2 className="font-editorial text-3xl leading-tight font-normal text-[#252925]">
                  Find and book a charger
                </h2>
                <p className="mt-1.5 text-[14px] text-[#5C6158]">
                  Check real-time charger availability, filter by connector and kW, reserve a
                  30-minute IST slot, and check in with QR.
                </p>
              </div>

              <HomeDriverPreview />
            </div>

            <Link
              href="/owner"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#A13E22] px-4 text-[14px] font-semibold text-white transition hover:bg-[#88331B] focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              <span>Find a charger</span>
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </article>

          {/* For Operators — Dark Pine Operations + Planning Card */}
          <article className="flex flex-col justify-between gap-5 rounded-xl border border-[#32463D] bg-[#1E2C26] p-5 text-[#FAF7EE] sm:p-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full border border-[#496356] bg-[#2B3E35] px-2.5 py-0.5 text-xs font-semibold text-[#E3EFE8]">
                  For operators
                </span>
                <span className="text-xs font-medium text-[#C2CDC7]">Illustrative preview</span>
              </div>

              <div>
                <h2 className="font-editorial text-3xl leading-tight font-normal text-[#FAF7EE]">
                  Run your charging stations
                </h2>
                <p className="mt-1.5 text-[14px] text-[#C2CDC7]">
                  Track live bookings, walk-in queues, faults, and revenue — with built-in{" "}
                  <span className="font-medium text-[#FAF7EE]">infrastructure planning</span> and
                  demand insights for authorized teams.
                </p>
              </div>

              {/* Compact Station Timeline & Walk-in Queue Preview */}
              <div className="grid gap-2.5 rounded-xl border border-[#354B41] bg-[#16211C] p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#FAF7EE]">
                    Lonavala food plaza · L1 &amp; L2
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF0E1] px-2 py-0.5 text-[11px] font-semibold text-[#8F3F08] tabular-nums">
                    <Clock className="size-3" aria-hidden />1 walk-in waiting
                  </span>
                </div>

                <div className="grid gap-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-7 font-semibold text-[#C2CDC7] tabular-nums">L1</span>
                    <div className="relative h-5 flex-1 overflow-hidden rounded bg-[#24342D]">
                      <span className="absolute inset-y-0.5 left-[12%] w-[36%] rounded-[3px] bg-[#E3EFE8] px-1.5 text-[10px] leading-4 font-semibold text-[#134D32]">
                        Rahul · 11:30
                      </span>
                      <span className="absolute inset-y-0 left-[22%] w-0.5 bg-[#E57368]" />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-7 font-semibold text-[#C2CDC7] tabular-nums">L2</span>
                    <div className="relative h-5 flex-1 overflow-hidden rounded bg-[#24342D]">
                      <span className="absolute inset-y-0.5 left-[20%] w-[28%] rounded-[3px] bg-[#B85D14] px-1.5 text-[10px] leading-4 font-semibold text-white">
                        Walk-in · 20 kWh
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 border-t border-[#2B3E35] pt-2 text-[11px] text-[#C2CDC7]">
                  <Compass className="size-3.5 shrink-0 text-[#E6BE94]" aria-hidden />
                  <span>
                    Unmet refusals raise corridor site rankings in Infrastructure planning.
                  </span>
                </div>
              </div>
            </div>

            <Link
              href="/operator"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#A13E22] px-4 text-[14px] font-semibold text-white transition hover:bg-[#88331B] focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1E2C26] focus-visible:outline-none"
            >
              <span>Open operator workspace</span>
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </article>
        </section>
      </div>
    </div>
  );
}
