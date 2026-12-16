import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  MapPin,
  Route,
  CalendarClock,
  Zap,
  PlugZap,
  MapPinned,
  Gauge,
} from "lucide-react";
import BackendStatus from "@/components/BackendStatus";
import HomeDriverPreview from "@/components/HomeDriverPreview";
import MobileLaunch from "@/components/mobile/MobileLaunch";
import { isMobileBuild } from "@/lib/target";

const roles = [
  {
    icon: PlugZap,
    role: "Drivers",
    heading: "Keep your time slot",
    copy: "If Lonavala fills up, look for a compatible bay at Kamshet for the same time. Review the tariff and charging estimate before you book, then check in by QR.",
    href: "/owner",
    action: "Find a charger",
  },
  {
    icon: CalendarClock,
    role: "Operators",
    heading: "Fit in a walk-in",
    copy: "See upcoming reservations alongside actual charging sessions. Check how much time a walk-in has before the next driver arrives and track requests you couldn’t serve.",
    href: "/operator",
    action: "Open operator workspace",
  },
  {
    icon: MapPinned,
    role: "Planners",
    heading: "See where demand spills over",
    copy: "A full bay can hide how many drivers needed it. Compare missed requests with usage and wait times to find sites worth expanding.",
    href: "/planner",
    action: "Explore planning tools",
  },
];

const insights = [
  {
    icon: Route,
    title: "Which stop can I reach?",
    copy: "The trip planner compares road distance, detour, expected wait and price. It recommends up to three first stops while keeping a 15% battery reserve on each leg.",
  },
  {
    icon: Gauge,
    title: "Where would another bay help?",
    copy: "Site scores combine nearby demand, charger use and waiting time with traffic and access estimates. Inspect the factors behind each ranking and the assumptions behind payback.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "How might EV adoption change?",
    copy: "A 24-month forecast uses seasonal patterns in monthly registrations for Pune and Pimpri-Chinchwad. Compare the forecast range with past trends and check predictions against 2025 results.",
  },
];

const frame = "mx-auto w-full max-w-[1360px] px-5 sm:px-10 lg:px-16";
const demoButton =
  "inline-flex min-h-12 items-center justify-center gap-5 rounded-full bg-burnt px-6 font-semibold text-white transition hover:bg-burnt-hover";

export default function Home() {
  if (isMobileBuild) return <MobileLaunch />;
  return (
    <div className="bg-paper text-pine">
      <header className={frame + " flex h-18 items-center justify-between gap-4"}>
        <Link href="/" className="flex items-center gap-2 text-xl font-bold tracking-tight">
          <span className="grid size-9 place-items-center rounded-xl bg-burnt text-white">
            <Zap size={19} fill="currentColor" aria-hidden />
          </span>
          EVConnect
        </Link>
        <nav
          aria-label="Explore EVConnect"
          className="hidden items-center gap-9 text-sm font-semibold md:flex"
        >
          <a className="hover:text-burnt" href="#corridor">
            Station explorer
          </a>
          <a className="hover:text-burnt" href="#network">
            How it works
          </a>
          <a className="hover:text-burnt" href="#intelligence">
            Smart planning
          </a>
        </nav>
        <Link
          href="/login"
          className="flex min-h-10 items-center gap-3 rounded-full bg-pine px-5 text-sm font-semibold text-paper hover:bg-pine-hover"
        >
          Sign in <ArrowUpRight size={16} aria-hidden />
        </Link>
      </header>
      <main>
        <section className="relative isolate overflow-hidden bg-[#11251f] text-paper">
          <div className="absolute inset-y-0 right-0 -z-20 hidden w-[80%] md:block">
            <Image
              src="/ghats-charging.webp"
              alt=""
              fill
              preload
              sizes="80vw"
              className="object-cover object-[64%_center]"
            />
          </div>
          <div className="absolute inset-0 -z-10 hidden bg-[linear-gradient(90deg,#11251f_20%,rgba(17,37,31,.90)_30%,rgba(17,37,31,.58)_42%,transparent_67%)] md:block" />
          <div className={frame + " py-12 md:py-20 lg:py-24"}>
            <p className="flex items-center gap-2 text-xs font-semibold tracking-[.15em] text-[#f4cea1] uppercase">
              <MapPin size={16} aria-hidden /> Pune–Mumbai pilot
            </p>
            <h1 className="mt-6 max-md:text-[13vw] font-serif font-normal text-inherit text-[clamp(2.9rem,6.6vw,6.4rem)] leading-[.98] tracking-[-.035em]">
              Your next charge,
              <br />
              <em className="text-[#ffdaab]">planned.</em>
            </h1>
            <p className="mt-6 max-w-md text-base leading-relaxed text-white/90 md:max-w-[43%] lg:text-lg">
              Find a charger that fits your car or scooter, reserve a bay and get another option if
              your first choice is full.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link href="/login" className={demoButton}>
                Try the demo <ArrowRight size={18} aria-hidden />
              </Link>
              <Link
                href="/owner/trip"
                className="inline-flex min-h-11 items-center gap-2 font-semibold hover:underline"
              >
                <Route size={18} aria-hidden /> Plan a trip
              </Link>
            </div>
          </div>
          <Image
            src="/ghats-charging.webp"
            width={1672}
            height={941}
            alt=""
            sizes="100vw"
            className="-mt-8 w-full mask-t-from-70% md:hidden"
          />
        </section>
        <section id="corridor" className={frame + " py-12 lg:py-16"}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif font-normal text-inherit text-4xl tracking-tight sm:text-5xl">
              Along the expressway
            </h2>
            <BackendStatus />
          </div>
          <HomeDriverPreview />
        </section>
        <section id="network" className="bg-limestone">
          <div className={frame + " py-16 lg:py-22"}>
            <p className="text-xs font-bold tracking-[.16em] text-burnt uppercase">How it works</p>
            <h2 className="mt-4 max-w-3xl font-serif font-normal text-inherit text-5xl leading-[1.05] tracking-tight sm:text-6xl">
              What happens when <em>every bay is full?</em>
            </h2>
            <div className="mt-10 grid gap-9 md:grid-cols-3">
              {roles.map(({ icon: Icon, role, heading, copy, href, action }) => (
                <article key={role} className="flex flex-col border-t border-warm-border pt-6">
                  <div className="flex items-center gap-3 font-semibold text-burnt">
                    <Icon aria-hidden size={22} />
                    For {role.toLowerCase()}
                  </div>
                  <h3 className="mt-5 text-xl font-semibold tracking-tight">{heading}</h3>
                  <p className="mt-2 mb-6 leading-7 text-muted-ink">{copy}</p>
                  <Link
                    href={href}
                    className="mt-auto flex items-center gap-2 font-semibold hover:text-burnt"
                  >
                    {action} <ArrowUpRight size={17} aria-hidden />
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section id="intelligence" className="bg-pine text-paper">
          <div
            className={frame + " grid gap-10 py-16 lg:grid-cols-[.85fr_1.15fr] lg:gap-20 lg:py-24"}
          >
            <div>
              <p className="text-xs font-bold tracking-[.16em] text-[#f4cea1] uppercase">
                Smart planning
              </p>
              <h2 className="mt-5 font-serif font-normal text-inherit text-5xl leading-[1.04] tracking-tight sm:text-6xl">
                From the next stop
                <br />
                <em className="text-[#ffdaab]">to the next two years.</em>
              </h2>
              <Link
                href="/login"
                className="mt-8 inline-flex items-center gap-3 border-b border-white/50 pb-1 font-semibold hover:text-[#ffdaab]"
              >
                Explore the demo accounts <ArrowRight size={17} aria-hidden />
              </Link>
            </div>
            <div className="divide-y divide-white/20">
              {insights.map(({ icon: Icon, title, copy }) => (
                <article key={title} className="flex gap-4 py-6 first:pt-0 last:pb-0">
                  <Icon className="mt-1 shrink-0 text-[#f4cea1]" size={23} aria-hidden />
                  <div>
                    <h3 className="text-xl font-semibold text-paper">{title}</h3>
                    <p className="mt-2 leading-7 text-white/75">{copy}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer
        className={
          frame + " flex flex-wrap items-center justify-between gap-4 py-7 text-sm text-muted-ink"
        }
      >
        <p>
          EVConnect pilot · Stations, charging activity and tariffs are simulated. Deposits use test
          payments.
        </p>
        <Link className="font-semibold text-burnt hover:underline" href="/register">
          Create a driver account
        </Link>
      </footer>
    </div>
  );
}
