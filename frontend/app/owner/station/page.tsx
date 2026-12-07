"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { LoadingState } from "@/components/States";
import StationView from "@/components/owner/StationView";

// The station view by query parameter, used by the mobile export (/owner/station/?id=5).
function Station() {
  return <StationView rawId={useSearchParams().get("id")} />;
}

export default function StationByQueryPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading station…" />}>
      <Station />
    </Suspense>
  );
}
