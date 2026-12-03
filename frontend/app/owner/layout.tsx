import AppHeader from "@/components/AppHeader";

const NAV = [
  { href: "/owner", label: "Find" },
  { href: "/owner/bookings", label: "My bookings" },
  { href: "/owner/trip", label: "Trip planner" },
];

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppHeader title="EV owner app" nav={NAV} />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-4">{children}</main>
    </>
  );
}
