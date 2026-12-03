import AppHeader from "@/components/AppHeader";
import MapView from "@/components/MapView";

export default function Page() {
  return (
    <>
      <AppHeader title="Planner portal" />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col p-4">
        <h1 className="text-2xl">Planner portal</h1>
        <p className="mt-2 mb-4 text-muted-foreground">
          Placeholder: forecasts and site recommendations come in Stage 5.
        </p>
        <div className="h-[420px] w-full overflow-hidden rounded-xl border">
          <MapView />
        </div>
      </main>
    </>
  );
}
