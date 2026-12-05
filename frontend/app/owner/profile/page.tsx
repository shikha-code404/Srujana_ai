"use client";

import BatteryScenario from "@/components/owner/BatteryScenario";
import VehicleForm from "@/components/owner/VehicleForm";
import { useAsync } from "@/hooks/useAsync";
import { api, unwrap } from "@/lib/api";
import { ErrorState, LoadingState } from "@/components/States";

export default function ProfilePage() {
  const vehicles = useAsync("my-vehicles", () => unwrap(api.GET("/api/v1/auth/vehicles")));
  const active = vehicles.data?.find((v) => v.active);
  return (
    <div className="space-y-5">
      <h2 className="text-xl font-semibold">My vehicle</h2>
      <p className="text-sm text-muted-foreground">
        Your active vehicle determines compatible chargers and range planning across Pune.
      </p>
      {vehicles.loading ? (
        <LoadingState label="Loading your vehicle…" />
      ) : vehicles.error ? (
        <ErrorState message={vehicles.error} onRetry={vehicles.reload} />
      ) : (
        <VehicleForm vehicle={vehicles.data?.find((v) => v.active)} />
      )}
      {active && <BatteryScenario year={active.model_year} type={active.vehicle_class} />}
    </div>
  );
}
