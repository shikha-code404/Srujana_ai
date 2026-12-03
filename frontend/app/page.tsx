import Link from "next/link";
import BackendStatus from "@/components/BackendStatus";

const sections = [
  { href: "/owner", title: "EV owner app", desc: "Find chargers, reserve slots, plan trips." },
  {
    href: "/operator",
    title: "Operator dashboard",
    desc: "Manage chargers, bookings and revenue.",
  },
  { href: "/planner", title: "Planner portal", desc: "Forecasts, charger map and site picks." },
];

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 p-4 sm:p-8">
      <h1 className="text-3xl">EVConnect</h1>
      <p className="mt-1 text-muted-foreground">
        EV charging platform — Pune pilot, proof of concept with sample data
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <BackendStatus />
        <Link href="/login" className="rounded-lg bg-foreground px-4 py-2 text-sm text-background">
          Log in
        </Link>
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {sections.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="rounded-xl border p-5 transition hover:border-foreground hover:bg-mint/30"
          >
            <h2 className="text-lg">{s.title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{s.desc}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
