"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { LoadingState } from "@/components/States";
import StationView from "@/components/owner/StationView";

// Web only (.web.tsx): a static export cannot pre-render every station id, so the mobile
// build serves the same view at /owner/station/?id={id}.
function Station() {
  return <StationView rawId={useParams<{ id: string }>().id} />;
}

export default function StationPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading station…" />}>
      <Station />
    </Suspense>
  );
}
