"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ExternalLink, Loader2, RefreshCw, Truck, XCircle } from "lucide-react";
import type { CourierInfo, Shipment } from "@/lib/ops-repository";
import {
  bookShipmentAction,
  cancelShipmentAction,
  pathaoAreasAction,
  pathaoCitiesAction,
  pathaoZonesAction,
  redxAreasAction,
  setShipmentStatusAction,
  syncShipmentAction,
} from "@/lib/actions/operations";
import { formatBdt } from "@/lib/currency";
import { formatDateTime } from "@/lib/format-date";
import { confirmDialog, promptDialog } from "@/lib/store/dialog";
import { ErrorText, inputClass, labelClass, primaryButton, secondaryButton, ShipmentStatusBadge } from "@/components/admin/ops/ui";

const SHIPMENT_STATUS_OPTIONS = [
  ["pending", "Booked, awaiting pickup"],
  ["in_transit", "In transit"],
  ["on_hold", "On hold"],
  ["delivered", "Delivered"],
  ["partial_delivered", "Partially delivered"],
  ["returned", "Returned to merchant"],
] as const;

const NOT_SHIPPABLE = ["cancelled", "returned", "delivered", "completed"];

type Place = { id: number; name: string };

/** Courier booking and tracking for one order (order detail page). */
export function ShipmentPanel({
  orderId,
  orderStatus,
  total,
  paymentStatus,
  remarks,
  couriers,
  shipments,
}: {
  orderId: string;
  orderStatus: string;
  total: number;
  paymentStatus: string;
  remarks?: string;
  couriers: CourierInfo[];
  shipments: Shipment[];
}) {
  const active = shipments.find((s) => s.isActive) ?? null;
  const past = shipments.filter((s) => !s.isActive);
  return (
    <div className="surface rounded-2xl p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display font-semibold flex items-center gap-2">
          <Truck size={18} className="text-brand" aria-hidden="true" /> Shipping
        </h2>
        {active && <ShipmentStatusBadge status={active.status} label={active.statusLabel} />}
      </div>
      {active ? (
        <ActiveShipment shipment={active} />
      ) : NOT_SHIPPABLE.includes(orderStatus) ? (
        <p className="text-sm text-black/50">This order is {orderStatus}; there is nothing to ship.</p>
      ) : (
        <BookingForm orderId={orderId} total={total} paymentStatus={paymentStatus} remarks={remarks} couriers={couriers} />
      )}
      {past.length > 0 && (
        <details className="rounded-xl border border-sand px-3 py-2 text-sm">
          <summary className="cursor-pointer text-black/60">Earlier bookings ({past.length})</summary>
          <ul className="mt-2 flex flex-col gap-1.5">
            {past.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-black/60">
                <span>
                  {s.courierLabel} · {s.trackingCode ?? s.consignmentId ?? s.merchantRef} · {formatDateTime(s.createdAt)}
                </span>
                <ShipmentStatusBadge status={s.status} label={s.statusLabel} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function ActiveShipment({ shipment: s }: { shipment: Shipment }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Something went wrong.");
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <dt className="text-xs text-black/50">Courier</dt>
          <dd className="font-medium">{s.courierLabel}</dd>
        </div>
        <div>
          <dt className="text-xs text-black/50">Tracking</dt>
          <dd className="font-mono text-xs">
            {s.trackingUrl ? (
              <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
                {s.trackingCode ?? s.consignmentId ?? "Open"} <ExternalLink size={12} aria-hidden="true" />
              </a>
            ) : (
              s.trackingCode ?? s.consignmentId ?? "—"
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-black/50">Cash to collect</dt>
          <dd className="font-medium">{formatBdt(s.codAmount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-black/50">Delivery fee</dt>
          <dd>{s.deliveryFee == null ? "—" : formatBdt(s.deliveryFee)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs text-black/50">Courier status</dt>
          <dd className="text-black/70">
            {s.courierStatus ?? "—"}
            {s.lastSyncedAt && <span className="text-xs text-black/40"> · checked {formatDateTime(s.lastSyncedAt)}</span>}
          </dd>
        </div>
      </dl>

      {s.lastError && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-inset ring-amber-200">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" /> Last status check failed: {s.lastError}
        </p>
      )}

      {s.events && s.events.length > 0 && (
        <ol className="relative ml-1.5 flex flex-col gap-3 border-l border-sand pl-4">
          {[...s.events].reverse().map((e) => (
            <li key={e.id} className="relative text-sm">
              <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-brand ring-2 ring-white" aria-hidden="true" />
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{e.statusLabel}</span>
                <span className="text-xs text-black/40">
                  {formatDateTime(e.createdAt)} · {e.source}
                </span>
              </div>
              {e.message && <p className="text-xs text-black/60">{e.message}</p>}
            </li>
          ))}
        </ol>
      )}

      {error && <ErrorText>{error}</ErrorText>}

      <div className="flex flex-wrap items-center gap-2">
        {s.courier !== "manual" && (
          <button type="button" disabled={isPending} onClick={() => act(() => syncShipmentAction(s.id))} className={secondaryButton}>
            {isPending ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Refresh status
          </button>
        )}
        <div className="flex items-center gap-1.5">
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Set status by hand" className="rounded-full border border-sand bg-white px-3 py-2 text-sm">
            <option value="">Set status…</option>
            {SHIPMENT_STATUS_OPTIONS.filter(([v]) => v !== s.status).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          {status && (
            <button
              type="button"
              disabled={isPending}
              onClick={async () => {
                const message = await promptDialog({
                  title: "Update shipment status",
                  message: status === "returned" ? "The order becomes Returned and its stock is put back." : status === "delivered" ? "The order becomes Delivered." : undefined,
                  inputLabel: "Note (optional)",
                  confirmLabel: "Update",
                });
                if (message === null) return;
                act(() => setShipmentStatusAction(s.id, status, message));
                setStatus("");
              }}
              className={primaryButton.replace("px-5 py-2.5", "px-4 py-2")}
            >
              Apply
            </button>
          )}
        </div>
        <button
          type="button"
          disabled={isPending}
          onClick={async () => {
            const reason = await promptDialog({
              title: "Cancel this shipment?",
              message: "The order can then be booked again. Also cancel the parcel in the courier's portal if it was not picked up.",
              inputLabel: "Reason (optional)",
              confirmLabel: "Cancel shipment",
              cancelLabel: "Keep",
              tone: "danger",
            });
            if (reason === null) return;
            act(() => cancelShipmentAction(s.id, reason));
          }}
          className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
        >
          <XCircle size={15} /> Cancel
        </button>
      </div>
    </div>
  );
}

function BookingForm({
  orderId,
  total,
  paymentStatus,
  remarks,
  couriers,
}: {
  orderId: string;
  total: number;
  paymentStatus: string;
  remarks?: string;
  couriers: CourierInfo[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const usable = couriers.filter((c) => c.configured);
  const [courier, setCourier] = useState(usable.find((c) => c.code !== "manual")?.code ?? "manual");
  const [cod, setCod] = useState(String(paymentStatus === "paid" ? 0 : total));
  const [weight, setWeight] = useState("0.5");
  const [note, setNote] = useState(remarks ?? "");
  const [deliveryType, setDeliveryType] = useState("home");
  // Pathao
  const [cities, setCities] = useState<Place[] | null>(null);
  const [zones, setZones] = useState<Place[]>([]);
  const [areas, setAreas] = useState<Place[]>([]);
  const [cityId, setCityId] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [areaId, setAreaId] = useState("");
  // RedX
  const [district, setDistrict] = useState("");
  const [redxAreas, setRedxAreas] = useState<Place[]>([]);
  const [redxArea, setRedxArea] = useState("");
  // Manual
  const [manual, setManual] = useState({ courierName: "", trackingCode: "", trackingUrl: "" });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (courier !== "pathao" || cities !== null) return;
    let live = true;
    pathaoCitiesAction().then((r) => {
      if (!live) return;
      if (r.ok) setCities(r.data);
      else {
        setCities([]);
        setError(r.error);
      }
    });
    return () => {
      live = false;
    };
  }, [courier, cities]);

  async function pickCity(id: string) {
    setCityId(id);
    setZoneId("");
    setAreaId("");
    setZones([]);
    setAreas([]);
    if (!id) return;
    const r = await pathaoZonesAction(Number(id));
    if (r.ok) setZones(r.data);
    else setError(r.error);
  }

  async function pickZone(id: string) {
    setZoneId(id);
    setAreaId("");
    setAreas([]);
    if (!id) return;
    const r = await pathaoAreasAction(Number(id));
    if (r.ok) setAreas(r.data);
    else setError(r.error);
  }

  async function findRedxAreas() {
    setLoading(true);
    const r = await redxAreasAction(district);
    setLoading(false);
    if (r.ok) setRedxAreas(r.data);
    else setError(r.error);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const codAmount = Number(cod);
    const weightKg = Number(weight);
    if (!Number.isFinite(codAmount) || codAmount < 0) return setError("Cash to collect must be 0 or more.");
    if (!Number.isFinite(weightKg) || weightKg < 0.1) return setError("Weight must be at least 0.1 kg.");
    let options: Record<string, unknown> = {};
    if (courier === "steadfast") options = { deliveryType };
    if (courier === "pathao") options = { cityId: cityId ? Number(cityId) : undefined, zoneId: zoneId ? Number(zoneId) : undefined, areaId: areaId ? Number(areaId) : undefined };
    if (courier === "redx") {
      const area = redxAreas.find((a) => String(a.id) === redxArea);
      if (!area) return setError("Choose the RedX delivery area.");
      options = { areaId: area.id, areaName: area.name };
    }
    if (courier === "manual") options = manual;
    startTransition(async () => {
      const r = await bookShipmentAction(orderId, { courier, codAmount, weightKg, note: note.trim() || undefined, options });
      if (!r.ok) return setError(r.error);
      router.refresh();
    });
  }

  const notConfigured = couriers.filter((c) => !c.configured);

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <span className={labelClass}>Courier</span>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Courier">
          {usable.map((c) => (
            <button
              key={c.code}
              type="button"
              role="radio"
              aria-checked={courier === c.code}
              onClick={() => {
                setCourier(c.code);
                setError(null);
              }}
              className={`rounded-full px-4 py-2 text-sm font-medium ring-1 ring-inset transition ${
                courier === c.code ? "bg-brand text-white ring-brand" : "bg-white text-black/70 ring-sand hover:ring-brand"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        {notConfigured.length > 0 && (
          <p className="mt-1.5 text-xs text-black/45">
            Not set up: {notConfigured.map((c) => c.label).join(", ")}. Add their API keys to the environment to book with them.
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="ship-cod" className={labelClass}>
            Cash to collect (৳)
          </label>
          <input id="ship-cod" type="number" min="0" step="1" value={cod} onChange={(e) => setCod(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="ship-weight" className={labelClass}>
            Weight (kg)
          </label>
          <input id="ship-weight" type="number" min="0.1" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} className={inputClass} />
        </div>
      </div>

      {courier === "steadfast" && (
        <div>
          <label htmlFor="ship-dt" className={labelClass}>
            Delivery type
          </label>
          <select id="ship-dt" value={deliveryType} onChange={(e) => setDeliveryType(e.target.value)} className={inputClass}>
            <option value="home">Home delivery</option>
            <option value="point">Pickup from Steadfast point</option>
          </select>
        </div>
      )}

      {courier === "pathao" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="pa-city" className={labelClass}>
              City
            </label>
            <select id="pa-city" value={cityId} onChange={(e) => pickCity(e.target.value)} className={inputClass} disabled={cities === null}>
              <option value="">{cities === null ? "Loading…" : "Auto-detect"}</option>
              {cities?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pa-zone" className={labelClass}>
              Zone
            </label>
            <select id="pa-zone" value={zoneId} onChange={(e) => pickZone(e.target.value)} className={inputClass} disabled={!cityId}>
              <option value="">{cityId ? "Choose zone" : "—"}</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pa-area" className={labelClass}>
              Area
            </label>
            <select id="pa-area" value={areaId} onChange={(e) => setAreaId(e.target.value)} className={inputClass} disabled={!zoneId}>
              <option value="">{zoneId ? "Optional" : "—"}</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {courier === "redx" && (
        <div className="flex flex-col gap-2">
          <label htmlFor="rx-district" className={labelClass}>
            RedX delivery area
          </label>
          <div className="flex gap-2">
            <input
              id="rx-district"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder="District (e.g. Dhaka) or 4-digit post code"
              className={inputClass}
            />
            <button type="button" onClick={findRedxAreas} disabled={!district.trim() || loading} className={secondaryButton}>
              {loading ? <Loader2 size={15} className="animate-spin" /> : "Find"}
            </button>
          </div>
          {redxAreas.length > 0 && (
            <select value={redxArea} onChange={(e) => setRedxArea(e.target.value)} className={inputClass} aria-label="RedX area">
              <option value="">Choose area ({redxAreas.length})</option>
              {redxAreas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {courier === "manual" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="mn-name" className={labelClass}>
              Courier name
            </label>
            <input id="mn-name" value={manual.courierName} onChange={(e) => setManual({ ...manual, courierName: e.target.value })} placeholder="e.g. Sundarban" className={inputClass} />
          </div>
          <div>
            <label htmlFor="mn-code" className={labelClass}>
              Tracking code
            </label>
            <input id="mn-code" value={manual.trackingCode} onChange={(e) => setManual({ ...manual, trackingCode: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label htmlFor="mn-url" className={labelClass}>
              Tracking link
            </label>
            <input id="mn-url" value={manual.trackingUrl} onChange={(e) => setManual({ ...manual, trackingUrl: e.target.value })} placeholder="https://…" className={inputClass} />
          </div>
        </div>
      )}

      <div>
        <label htmlFor="ship-note" className={labelClass}>
          Note for the rider <span className="font-normal text-black/40">(optional)</span>
        </label>
        <input id="ship-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={inputClass} />
      </div>

      {error && <ErrorText>{error}</ErrorText>}
      <button
        type="submit"
        disabled={isPending}
        onClick={async (e) => {
          if (courier !== "manual" && Number(cod) === 0 && paymentStatus !== "paid") {
            e.preventDefault();
            if (await confirmDialog({ title: "Book without collecting cash?", message: "Cash to collect is 0 but the order is not marked paid.", confirmLabel: "Book anyway" })) {
              (e.target as HTMLButtonElement).form?.requestSubmit();
            }
          }
        }}
        className={`${primaryButton} self-start`}
      >
        {isPending ? <Loader2 size={16} className="animate-spin" /> : <Truck size={16} />} {courier === "manual" ? "Save tracking" : "Book parcel"}
      </button>
    </form>
  );
}
