import Image from "next/image";
import Link from "@/components/WorkspaceLink";

export function BrandWordmark({ alt, className }: { alt: string; className: string }) {
  return (
    <Image
      src="/evconnect-wordmark.webp"
      alt={alt}
      width={640}
      height={168}
      unoptimized
      loading="eager"
      className={className}
    />
  );
}

export default function BrandLink() {
  return (
    <Link
      href="/"
      aria-label="EVConnect home"
      className="flex min-h-11 shrink-0 items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-burnt"
    >
      <BrandWordmark alt="" className="h-auto w-36 sm:w-40 lg:w-44" />
    </Link>
  );
}
