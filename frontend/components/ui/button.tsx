import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Loader2 } from "lucide-react";
import { Slot } from "radix-ui";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-[14px] font-semibold whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F4F0E7] active:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-[#A13E22] text-white hover:bg-[#88331B] active:bg-[#702814]",
        outline:
          "border-[#D8D0C0] bg-[#FFFCF6] text-[#252925] hover:bg-[#EAE3D3] active:bg-[#DFD6C2]",
        secondary:
          "bg-[#1E2C26] text-[#FAF7EE] hover:bg-[#293C34] active:bg-[#141F1B] focus-visible:ring-[#1E2C26]",
        subtle:
          "bg-[#EAE3D3] text-[#252925] hover:bg-[#DFD6C2] active:bg-[#D2C7AE]",
        ghost: "text-[#252925] hover:bg-[#EAE3D3]/80 active:bg-[#EAE3D3]",
        destructive:
          "border-[#A62B21]/35 bg-[#FCECEB] text-[#A62B21] hover:bg-[#F9D8D6] active:bg-[#F4C2BF] focus-visible:ring-[#A62B21]",
        "destructive-solid":
          "bg-[#A62B21] text-white hover:bg-[#8B2119] active:bg-[#701912] focus-visible:ring-[#A62B21]",
        link: "text-[#A13E22] underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-[42px] gap-2 px-4 py-2",
        sm: "min-h-9 gap-1.5 px-3 py-1.5 text-[13px]",
        lg: "min-h-[44px] gap-2 px-5 py-2.5",
        xs: "min-h-7 gap-1 px-2.5 text-xs",
        icon: "size-[42px]",
        "icon-sm": "size-9",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    loading?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  if (asChild) {
    return (
      <Comp
        data-slot="button"
        data-variant={variant}
        data-size={size}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      >
        {children}
      </Comp>
    );
  }

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn("relative", buttonVariants({ variant, size, className }))}
      {...props}
    >
      {/* Preserves intrinsic button width while loading */}
      <span className={cn("inline-flex items-center justify-center gap-2", loading && "invisible")}>
        {children}
      </span>
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Loader2 className="size-4 animate-spin" aria-hidden />
        </span>
      )}
    </Comp>
  );
}

export { Button, buttonVariants };
