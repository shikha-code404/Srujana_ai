import BrandLink from "@/components/BrandLink";
import Image from "next/image";
import { MapPin, Zap } from "lucide-react";

const captions = [
  ["Your next charge,", "planned."],
  ["Every trip", "starts here."],
  ["Find a match", "for your EV."],
  ["Plan around", "your range."],
];

export default function AccessLayout({
  step = 0,
  action,
  children,
}: {
  step?: 0 | 1 | 2 | 3;
  action: React.ReactNode;
  children: React.ReactNode;
}) {
  const [line, emphasis] = captions[step];
  return (
    <div className="min-h-dvh bg-paper text-pine">
      <div className="mx-auto flex min-h-dvh max-w-[1600px] flex-col px-5 sm:px-8 lg:px-10">
        <header className="flex h-17 items-center justify-between gap-3 lg:h-20">
          <BrandLink />
          <div className="text-sm font-semibold">{action}</div>
        </header>
        <main className="grid flex-1 gap-7 max-lg:content-start pb-8 lg:grid-cols-2 lg:gap-10">
          <aside className="relative isolate h-32 overflow-hidden rounded-2xl bg-hero text-paper sm:h-44 lg:sticky lg:top-6 lg:h-[calc(100dvh-7rem)] lg:min-h-[540px] lg:rounded-3xl">
            <div className="absolute inset-0 -z-20">
              <Image
                src="/charging-port.webp"
                alt=""
                fill
                preload
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="object-cover object-[65%_73%] lg:object-[62%_58%]"
              />
            </div>
            <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#11251f_0%,#11251fe0_39%,transparent_86%)] lg:bg-[linear-gradient(180deg,#11251fcf_0%,#11251f80_31%,transparent_54%,transparent_81%,#0d1e19ef)]" />
            <div className="flex h-full flex-col justify-center px-5 sm:px-8 lg:justify-between lg:p-[8%]">
              <div>
                <p className="flex items-center gap-2 text-[10px] font-semibold tracking-[.14em] text-gold uppercase lg:text-xs">
                  <MapPin size={15} aria-hidden /> Pune–Mumbai pilot
                </p>
                <p className="mt-2 font-serif text-[clamp(1.75rem,9vw,2.25rem)] leading-[.98] tracking-tight sm:text-5xl lg:mt-6 lg:text-[clamp(3rem,min(5.4vw,9vh),6rem)]">
                  {line}
                  <br />
                  <em className="text-apricot">{emphasis}</em>
                </p>
              </div>
              <div className="hidden items-center gap-3 text-sm font-semibold lg:flex">
                Pune <span className="h-px flex-1 bg-white/60" />
                <span className="flex items-center gap-2">
                  <Zap size={15} className="text-apricot" aria-hidden /> Lonavala
                </span>
                <span className="h-px flex-1 bg-white/60" /> Mumbai
              </div>
            </div>
          </aside>
          <div
            className={`mx-auto w-full min-w-0 self-center lg:py-6 [&_button[type=submit]]:min-h-12 [&_button[type=submit]]:rounded-full [&_input[data-slot=input]]:h-12 [&_input[data-slot=input]]:bg-white [&_input[data-slot=input]]:text-base ${step ? "max-w-lg" : "max-w-md"}`}
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
