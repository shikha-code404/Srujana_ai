"use client";

import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function ResponsiveDetailSheet({
  open,
  onClose,
  title,
  description,
  backLabel = "Back to map",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  backLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="top-auto right-0 bottom-0 left-0 max-h-[86dvh] w-full max-w-none translate-x-0 translate-y-0 grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto rounded-t-xl rounded-b-none border border-[#D8D0C0] bg-[#FFFCF6] p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-lg sm:top-4 sm:right-4 sm:bottom-4 sm:left-auto sm:max-h-[calc(100dvh-2rem)] sm:max-w-[460px] sm:rounded-xl sm:p-6">
        <DialogHeader className="border-b border-[#D8D0C0] pb-3">
          <DialogTitle className="pr-8 text-[20px] leading-snug font-semibold text-[#252925]">
            {title}
          </DialogTitle>
          {description && (
            <DialogDescription className="text-[13px] text-[#5C6158]">
              {description}
            </DialogDescription>
          )}
        </DialogHeader>

        <div className="grid gap-5">{children}</div>

        <div className="sticky bottom-0 -mx-5 -mb-5 border-t border-[#D8D0C0] bg-[#FFFCF6]/95 px-5 py-3 backdrop-blur-xs sm:-mx-6 sm:-mb-6 sm:px-6">
          <Button variant="outline" className="w-full" onClick={onClose}>
            <ArrowLeft className="size-4" aria-hidden />
            <span>{backLabel}</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
