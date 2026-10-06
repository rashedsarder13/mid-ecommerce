"use client";

import { VariantBadge } from "@/components/ui/VariantBadge";
import { SkuLabel } from "@/components/ui/SkuText";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useCartStore, cartSubtotal } from "@/lib/store/cart";
import { useMounted } from "@/lib/hooks/useMounted";
import { SafeImage } from "@/components/ui/SafeImage";
import { Price } from "@/components/ui/Price";
import { QuantityInput } from "@/components/ui/QuantityInput";
import { EmptyState } from "@/components/ui/EmptyState";
import { DELIVERY_AREAS, deliveryCharge } from "@/lib/delivery";
import { CheckoutFormErrors, CheckoutFormValues, sanitizeBangladeshPhoneInput, validateCheckoutForm } from "@/lib/validation";
import { createOrderAction } from "@/lib/actions/orders";
import { findCustomerByPhoneAction } from "@/lib/actions/customers";
import { saveLastOrder } from "@/lib/store/last-order";
import { clearCheckoutDetails, saveCheckoutDetails, useSavedCheckoutDetails } from "@/lib/store/checkout-details";
import { formatBdt } from "@/lib/currency";

const EMPTY_FORM: CheckoutFormValues = {
  fullName: "",
  phone: "",
  area: "INSIDE", // Inside Dhaka is preselected
  address: "",
  remarks: "",
};

export default function CheckoutPage() {
  const lines = useCartStore((s) => s.lines);
  const setQuantity = useCartStore((s) => s.setQuantity);
  const removeLine = useCartStore((s) => s.removeLine);
  const clearCart = useCartStore((s) => s.clear);
  const mounted = useMounted();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [orderPlaced, setOrderPlaced] = useState(false);
  // Mobile bar: true once it has settled under the Order Summary (no longer pinned to the screen bottom).
  const [barResting, setBarResting] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Until the shopper edits anything, the form shows the details saved on this device at their last order.
  const saved = useSavedCheckoutDetails();
  const [draft, setDraft] = useState<CheckoutFormValues | null>(null);
  const values: CheckoutFormValues = draft ?? (saved ? { ...saved, remarks: "" } : EMPTY_FORM);
  const setValues = (update: (v: CheckoutFormValues) => CheckoutFormValues) => setDraft((d) => update(d ?? values));
  const [errors, setErrors] = useState<CheckoutFormErrors>({});

  function forgetSavedDetails() {
    clearCheckoutDetails();
    setValues((v) => ({ ...EMPTY_FORM, remarks: v.remarks }));
    setErrors({});
  }

  const subtotal = cartSubtotal(lines);
  const shippingCharge = values.area ? deliveryCharge(values.area) : null;
  const total = subtotal + (shippingCharge ?? 0);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      const bar = barRef.current;
      const summary = summaryRef.current;
      if (!bar || !summary) return;
      // The bar sits one grid gap below the Order Summary; it rests there once that spot is above the line where it would otherwise be pinned.
      const gap = parseFloat(getComputedStyle(summary.parentElement as HTMLElement).rowGap) || 0;
      const pinnedBottom = parseFloat(getComputedStyle(bar).bottom) || 0;
      const pinnedTop = window.innerHeight - pinnedBottom - bar.offsetHeight;
      setBarResting(summary.getBoundingClientRect().bottom + gap <= pinnedTop);
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  });

  // Returning customers: fill in the name and address we already have for this number (never overwriting what was typed).
  async function prefillFromPhone() {
    const known = await findCustomerByPhoneAction(values.phone);
    if (!known) return;
    setValues((v) => ({
      ...v,
      fullName: v.fullName.trim() ? v.fullName : known.fullName,
      address: v.address.trim() ? v.address : known.address,
    }));
    setErrors((e) => ({
      ...e,
      fullName: known.fullName ? undefined : e.fullName,
      address: known.address ? undefined : e.address,
    }));
  }

  function updateField<K extends keyof CheckoutFormValues>(key: K, value: CheckoutFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function handlePhoneChange(raw: string) {
    const { value, error } = sanitizeBangladeshPhoneInput(raw, values.phone);
    updateField("phone", value);
    if (error) setErrors((e) => ({ ...e, phone: error }));
  }

  function handleSubmit(e: React.FormEvent | React.MouseEvent) {
    e.preventDefault();
    setSubmitError(null);
    const validationErrors = validateCheckoutForm(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;
    if (lines.length === 0) {
      setSubmitError("Your cart is empty.");
      return;
    }

    startTransition(async () => {
      const result = await createOrderAction({
        customer: {
          fullName: values.fullName.trim(),
          phone: values.phone.trim(),
          area: values.area as "INSIDE" | "OUTSIDE",
          address: values.address.trim(),
          remarks: values.remarks.trim() || undefined,
        },
        items: lines.map((l) => ({
          productId: l.productId,
          productSlug: l.productSlug,
          variantId: l.variantId,
          name: l.name,
          variantName: l.variantName,
          image: l.image,
          unitPrice: l.unitPrice,
          quantity: l.quantity,
        })),
      });

      if (!result.ok) {
        setSubmitError(result.error);
        return;
      }

      saveLastOrder(result.order);
      saveCheckoutDetails({
        fullName: values.fullName.trim(),
        phone: values.phone.trim(),
        area: values.area as "INSIDE" | "OUTSIDE",
        address: values.address.trim(),
      });
      setOrderPlaced(true); // keep the form visible while navigating; avoids flashing the empty-cart state
      clearCart();
      router.push(`/order-confirmation/${result.order.id}`);
    });
  }

  if (mounted && lines.length === 0 && !orderPlaced) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <EmptyState
          title="Your cart is empty"
          description="Add products to your cart before checking out."
          action={
            <Link href="/products" className="bg-brand text-white rounded-full px-5 py-2.5 font-medium hover:bg-brand-dark">
              Browse Products
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-28 lg:pb-8">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold mb-6">Checkout</h1>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <form id="checkout-form" onSubmit={handleSubmit} className="lg:col-span-2 flex flex-col gap-5" noValidate>
          <div className="surface rounded-2xl p-5 flex flex-col gap-4">
            <h2 className="font-display font-semibold text-lg">Customer Information</h2>

            {saved && !orderPlaced && (
              <p className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand/5 px-4 py-2.5 text-xs text-black/70">
                <span>We filled in your details from your last order.</span>
                <button type="button" onClick={forgetSavedDetails} className="font-medium text-brand hover:underline">
                  Not you? Clear
                </button>
              </p>
            )}

            <div>
              <label htmlFor="phone" className="block text-sm font-medium mb-1">
                Phone Number <span className="text-brand">*</span>
              </label>
              <input
                id="phone"
                name="tel"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                pattern="01[3-9][0-9]{8}"
                placeholder="01XXXXXXXXX"
                value={values.phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                onBlur={prefillFromPhone}
                className={`w-full rounded-xl border px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand ${errors.phone ? "border-red-400" : "border-sand"
                  }`}
                aria-invalid={!!errors.phone}
                aria-describedby={errors.phone ? "phone-error" : undefined}
              />
              {errors.phone && (
                <p id="phone-error" className="text-xs text-red-600 mt-1" role="alert">
                  {errors.phone}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="fullName" className="block text-sm font-medium mb-1">
                Full Name <span className="text-brand">*</span>
              </label>
              <input
                id="fullName"
                name="name"
                autoComplete="name"
                placeholder="Your full name"
                value={values.fullName}
                onChange={(e) => updateField("fullName", e.target.value)}
                className={`w-full rounded-xl border px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand ${errors.fullName ? "border-red-400" : "border-sand"
                  }`}
                aria-invalid={!!errors.fullName}
                aria-describedby={errors.fullName ? "fullName-error" : undefined}
              />
              {errors.fullName && (
                <p id="fullName-error" className="text-xs text-red-600 mt-1" role="alert">
                  {errors.fullName}
                </p>
              )}
            </div>

            <fieldset>
              <legend className="block text-sm font-medium mb-2">
                Delivery Area <span className="text-brand">*</span>
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-describedby={errors.area ? "area-error" : undefined}>
                {DELIVERY_AREAS.map((a) => (
                  <label
                    key={a.value}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm cursor-pointer transition-colors ${values.area === a.value ? "border-brand bg-brand/5" : errors.area ? "border-red-400" : "border-sand hover:border-brand/50"
                      }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <input
                        type="radio"
                        name="area"
                        value={a.value}
                        checked={values.area === a.value}
                        onChange={() => updateField("area", a.value)}
                        className="accent-brand"
                      />
                      {a.label}
                    </span>
                    <span className="text-black/60">{formatBdt(a.charge)}</span>
                  </label>
                ))}
              </div>
              {errors.area && (
                <p id="area-error" className="text-xs text-red-600 mt-1" role="alert">
                  {errors.area}
                </p>
              )}
            </fieldset>

            <div>
              <label htmlFor="address" className="block text-sm font-medium mb-1">
                Shipping Address <span className="text-brand">*</span>
              </label>
              <textarea
                id="address"
                name="street-address"
                autoComplete="street-address"
                rows={3}
                placeholder="House, road, area / city"
                value={values.address}
                onChange={(e) => updateField("address", e.target.value)}
                className={`w-full rounded-xl border px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand resize-none ${errors.address ? "border-red-400" : "border-sand"
                  }`}
                aria-invalid={!!errors.address}
                aria-describedby={errors.address ? "address-error" : undefined}
              />
              {errors.address && (
                <p id="address-error" className="text-xs text-red-600 mt-1" role="alert">
                  {errors.address}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="remarks" className="block text-sm font-medium mb-1">
                Note (optional)
              </label>
              <textarea
                id="remarks"
                rows={2}
                placeholder="Delivery instructions, gift note, etc."
                value={values.remarks}
                onChange={(e) => updateField("remarks", e.target.value)}
                className="w-full rounded-xl border border-sand px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand resize-none"
              />
            </div>
          </div>

          <div className="surface rounded-2xl p-5">
            <h2 className="font-display font-semibold text-lg mb-2">Payment</h2>
            <div className="flex items-center gap-2 border border-brand bg-brand/5 rounded-xl px-4 py-3">
              <input type="radio" checked readOnly className="accent-brand" aria-label="Cash on Delivery" />
              <span className="text-sm font-medium">Cash on Delivery</span>
            </div>
          </div>

          {submitError && (
            <p className="text-sm font-medium text-red-600" role="alert">
              {submitError}
            </p>
          )}
        </form>

        <div ref={summaryRef} className="surface rounded-2xl p-5 h-fit lg:sticky lg:top-24 flex flex-col gap-4">
          <h2 className="font-display font-semibold text-lg">Order Summary</h2>

          <div className="flex flex-col gap-3 max-h-72 overflow-y-auto pr-1">
            {lines.map((line) => (
              <div key={line.lineId} className="flex gap-3 items-center">
                <div className="relative w-14 h-14 shrink-0 rounded-lg overflow-hidden bg-cream">
                  <SafeImage src={line.image} alt={line.name} fill sizes="56px" className="object-contain" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium line-clamp-1">{line.name}</p>
                  <SkuLabel sku={line.sku} className="mt-1" />
                  {line.variantName && <VariantBadge label={line.variantName} className="mt-1" />}
                  <div className="flex items-center justify-between mt-1">
                    <QuantityInput value={line.quantity} max={line.maxStock} onChange={(q) => setQuantity(line.lineId, q)} />
                    <button
                      onClick={() => removeLine(line.lineId)}
                      aria-label={`Remove ${line.name}`}
                      className="p-1.5 rounded-full hover:bg-sand text-black/40 hover:text-red-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <Price amountBdt={line.unitPrice * line.quantity} className="text-sm font-semibold shrink-0" />
              </div>
            ))}
          </div>

          <div className="border-t border-sand pt-3 flex flex-col gap-2 text-sm">
            <div className="flex justify-between">
              <span className="text-black/60">Subtotal</span>
              <Price amountBdt={subtotal} className="font-medium" />
            </div>
            <div className="flex justify-between">
              <span className="text-black/60">Delivery Charge</span>
              <span className="font-medium">
                {shippingCharge === null ? "Choose delivery area" : <Price amountBdt={shippingCharge} />}
              </span>
            </div>
            <div className="flex justify-between text-base font-display font-semibold pt-2 border-t border-sand">
              <span>Total</span>
              <Price amountBdt={total} className="text-brand" />
            </div>
          </div>

          <button
            onClick={handleSubmit}
            disabled={isPending}
            className="hidden lg:block bg-brand text-white font-semibold rounded-full py-3 hover:bg-brand-dark transition-colors disabled:opacity-60"
          >
            {isPending ? "Placing Order..." : "Place Order"}
          </button>
          <p className="text-xs text-black/40 text-center">
            Payment is Cash on Delivery.
          </p>
        </div>

        {/* Mobile: pinned above the bottom nav while scrolling; rests right under the Order Summary at the end of the page */}
        <div
          ref={barRef}
          className="lg:hidden sticky z-30 surface rounded-2xl p-3 flex items-center gap-3 shadow-lg"
          style={{ bottom: "calc(4.25rem + env(safe-area-inset-bottom, 0px) + 0.5rem)" }}
        >
          {/* The Order Summary above already shows the total once the bar has settled beneath it. */}
          {!barResting && (
            <div className="shrink-0 pl-1">
              <span className="block text-[11px] text-black/50 leading-tight">Total</span>
              <Price amountBdt={total} className="font-display text-lg font-semibold text-brand leading-tight" />
            </div>
          )}
          <button
            type="submit"
            form="checkout-form"
            disabled={isPending}
            className="flex-1 bg-brand text-white font-semibold rounded-full py-3 hover:bg-brand-dark active:scale-[0.98] transition-all disabled:opacity-60"
          >
            {isPending ? "Placing Order..." : "Place Order"}
          </button>
        </div>
      </div>
    </div>
  );
}
