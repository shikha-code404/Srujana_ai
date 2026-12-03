import * as React from "react";
import { cn } from "cn";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-[42px] w-full min-w-0 rounded-lg border border-[#D8D0C0] bg-[#FFFCF6] px-3 py-2 text-[15px] text-[#252925] transition-colors outline-none selection:bg-[#A13E22] selection:text-white placeholder:text-[#5C6158]/75 focus-visible:border-[#A13E22] focus-visible:ring-2 focus-visible:ring-[#A13E22]/25 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-[#EAE3D3]/60 disabled:opacity-60 aria-invalid:border-[#A62B21] aria-invalid:ring-2 aria-invalid:ring-[#A62B21]/20",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
