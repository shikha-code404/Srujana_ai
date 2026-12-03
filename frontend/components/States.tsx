import { AlertCircle, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="space-y-3 rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-4"
    >
      <Skeleton className="h-5 w-44 bg-[#EAE3D3]" />
      <Skeleton className="h-14 w-full bg-[#EAE3D3]" />
      <Skeleton className="h-14 w-full bg-[#EAE3D3]" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function MapWorkspaceSkeleton({ label = "Loading map workspace…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(340px,1fr)]"
    >
      <Skeleton className="h-[58dvh] min-h-[380px] rounded-xl bg-[#EAE3D3] lg:h-[calc(100dvh-13rem)]" />
      <div className="hidden space-y-2 rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-3 lg:block">
        <Skeleton className="h-6 w-36 bg-[#EAE3D3]" />
        <Skeleton className="h-16 w-full bg-[#EAE3D3]" />
        <Skeleton className="h-16 w-full bg-[#EAE3D3]" />
        <Skeleton className="h-16 w-full bg-[#EAE3D3]" />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5B2AE] bg-[#FCECEB] p-4 text-[14px]"
    >
      <div className="flex items-start gap-2.5 text-[#A62B21]">
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p className="font-medium">{message}</p>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function EmptyState({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-[#D8D0C0] bg-[#FFFCF6] p-6 text-center text-[14px] text-[#5C6158]">
      <Inbox className="size-5 text-[#5C6158]/70" aria-hidden />
      <div>{children}</div>
      {action}
    </div>
  );
}

export function FilteredEmptyState({
  message,
  onReset,
  resetLabel = "Clear filters",
}: {
  message: string;
  onReset: () => void;
  resetLabel?: string;
}) {
  return (
    <EmptyState
      action={
        <Button variant="outline" onClick={onReset}>
          {resetLabel}
        </Button>
      }
    >
      {message}
    </EmptyState>
  );
}
