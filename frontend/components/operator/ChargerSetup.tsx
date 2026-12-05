"use client";

import { useState, type FormEvent } from "react";
import { PlusCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { api, unwrap, type Connector } from "@/lib/api";

export default function ChargerSetup({
  stationId,
  onAdded,
}: {
  stationId: number;
  onAdded: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ error: boolean; message: string } | null>(null);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const connector = data.get("connector") as Connector;
    setPending(true);
    setStatus(null);
    try {
      const charger = await unwrap(
        api.POST("/api/v1/operator/stations/{station_id}/chargers", {
          params: { path: { station_id: stationId } },
          body: {
            code: String(data.get("code")).toUpperCase(),
            charger_type: ["LECCS", "Type 6", "Proprietary"].includes(connector)
              ? (data.get("charging_type") as "AC" | "DC")
              : connector === "Type 2"
                ? "AC"
                : "DC",
            supported_brands: String(data.get("brands") ?? "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            supported_models: String(data.get("models") ?? "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            access_notes: String(data.get("access_notes") ?? ""),
            connector,
            power_kw: Number(data.get("power")),
            price_per_kwh: String(data.get("price")),
          },
        }),
      );
      form.reset();
      setStatus({
        error: false,
        message: `${charger.code} added. Waiting for the charger to connect.`,
      });
      onAdded();
    } catch (error) {
      setStatus({ error: true, message: (error as Error).message });
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-4 sm:p-5">
      <summary className="inline-flex min-h-10 cursor-pointer items-center gap-2 font-semibold text-[#252925]">
        <PlusCircle className="size-4 text-[#A13E22]" aria-hidden />
        <span>Add a charger</span>
      </summary>
      <form onSubmit={add} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid gap-1 text-sm font-medium text-[#252925]">
          Charger code
          <Input
            name="code"
            required
            maxLength={20}
            pattern="[A-Za-z0-9][A-Za-z0-9_\-]{0,19}"
            placeholder="L3"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-[#252925]">
          Charger connector
          <NativeSelect name="connector" className="w-full">
            <NativeSelectOption value="CCS2">CCS2 (DC)</NativeSelectOption>
            <NativeSelectOption value="CHAdeMO">CHAdeMO (DC)</NativeSelectOption>
            <NativeSelectOption value="Type 2">Type 2 (AC)</NativeSelectOption>
            <NativeSelectOption value="LECCS">LECCS (2W)</NativeSelectOption>
            <NativeSelectOption value="Type 6">Type 6 (2W)</NativeSelectOption>
            <NativeSelectOption value="Proprietary">Proprietary (2W)</NativeSelectOption>
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-sm font-medium text-[#252925]">
          Power (kW)
          <Input
            name="power"
            type="number"
            className="tabular-nums"
            min="0.1"
            max="1000"
            step="0.1"
            defaultValue="60"
            required
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-[#252925]">
          Tariff (₹/kWh)
          <Input
            name="price"
            type="number"
            className="tabular-nums"
            min="0"
            max="999999.99"
            step="0.01"
            defaultValue="22"
            required
          />
        </label>
        <label className="grid gap-1 text-sm">
          Two-wheeler charging mode
          <NativeSelect name="charging_type">
            <option>DC</option>
            <option>AC</option>
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-sm">
          Supported 2W brands
          <Input name="brands" placeholder="Ather, Hero VIDA" maxLength={500} />
        </label>
        <label className="grid gap-1 text-sm">
          Model restrictions
          <Input name="models" placeholder="Required for proprietary systems" maxLength={500} />
        </label>
        <label className="grid gap-1 text-sm">
          Access requirements
          <Input
            name="access_notes"
            placeholder="Network app or portable charger needed"
            maxLength={300}
          />
        </label>
        <div className="sm:col-span-2 lg:col-span-4">
          <Button type="submit" loading={pending} disabled={pending}>
            Add charger
          </Button>
        </div>
      </form>
      {status && (
        <p
          role={status.error ? "alert" : "status"}
          className={`mt-3 rounded-lg px-3 py-2 text-sm ${
            status.error ? "bg-[#FCECEB] text-[#A62B21]" : "bg-[#E3EFE8] text-[#134D32]"
          }`}
        >
          {status.message}
        </p>
      )}
    </details>
  );
}
