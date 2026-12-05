import Link from "next/link";
import VehicleForm from "@/components/owner/VehicleForm";

export default function RegisterPage() {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 p-5 sm:p-8">
      <Link href="/login" className="text-sm underline">
        Already registered? Log in
      </Link>
      <h1 className="text-3xl font-semibold">Create your driver profile</h1>
      <p className="text-muted-foreground">
        Find compatible charging across Pune. Add your vehicle to get started.
      </p>
      <VehicleForm register />
    </main>
  );
}
