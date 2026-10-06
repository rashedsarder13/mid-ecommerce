/** Delivery areas the backend understands (`orderArea`). The charge is fixed per area on the server (INSIDE 80 / OUTSIDE 120 BDT). */
export type DeliveryArea = "INSIDE" | "OUTSIDE";

export const DELIVERY_AREAS: { value: DeliveryArea; label: string; charge: number }[] = [
  { value: "INSIDE", label: "Inside Dhaka", charge: 80 },
  { value: "OUTSIDE", label: "Outside Dhaka", charge: 120 },
];

export const deliveryCharge = (area: DeliveryArea) => DELIVERY_AREAS.find((a) => a.value === area)?.charge ?? 0;
export const areaLabel = (area: string | null | undefined) => DELIVERY_AREAS.find((a) => a.value === area)?.label ?? "";
