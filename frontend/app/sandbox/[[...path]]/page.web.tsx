import Sandbox from "@/components/SandboxWorkspace";

// The shell contains no visitor data. Only the browser opens session storage.
export function generateStaticParams() {
  return [
    [],
    ["owner"],
    ["owner", "bookings"],
    ["owner", "trip"],
    ["owner", "profile"],
    ["operator"],
    ["planner"],
  ].map((path) => ({ path }));
}
export default Sandbox;
