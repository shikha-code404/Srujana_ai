import MapView from "@/components/MapView";

export default function Page() {
  return (
    <main className="flex flex-1 flex-col p-8">
      <h1 className="text-2xl font-bold">Planner portal</h1>
      <p className="mt-2 mb-4 text-gray-600">Placeholder — analytics come in Stage 5.</p>
      <div className="h-[500px] w-full overflow-hidden rounded-lg border border-gray-300">
        <MapView />
      </div>
    </main>
  );
}
