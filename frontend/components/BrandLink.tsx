import Link from "next/link";
import { Zap } from "lucide-react";

export default function BrandLink() {
  return (
    <Link
      href="/"
      aria-label="EVConnect home"
      className="flex items-center gap-2 rounded-xl text-xl font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-burnt"
    >
      <span className="grid size-9 place-items-center rounded-xl bg-burnt text-white">
        <Zap size={19} fill="currentColor" aria-hidden />
      </span>
      EVConnect
    </Link>
  );
}
