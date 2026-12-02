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
    <main className="mx-auto w-full max-w-4xl flex-1 p-8">
      <h1 className="text-3xl font-bold">EVConnect</h1>
      <p className="mt-1 text-gray-600">EV charging platform — Pune pilot</p>
      <div className="mt-4">
        <BackendStatus />
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {sections.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="rounded-lg border border-gray-300 p-5 transition hover:border-gray-500 hover:shadow"
          >
            <h2 className="text-lg font-semibold">{s.title}</h2>
            <p className="mt-2 text-sm text-gray-600">{s.desc}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
