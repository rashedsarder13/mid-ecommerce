import { StaticPage, staticPageMetadata } from "@/components/layout/StaticPage";

const SLUG = "shipping-policy"; // content managed under Admin → Pages

export function generateMetadata() {
  return staticPageMetadata(SLUG);
}

export default function ShippingPage() {
  return <StaticPage slug={SLUG} />;
}
