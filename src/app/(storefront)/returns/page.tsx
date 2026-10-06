import { StaticPage, staticPageMetadata } from "@/components/layout/StaticPage";

const SLUG = "returns-policy"; // content managed under Admin → Pages

export function generateMetadata() {
  return staticPageMetadata(SLUG);
}

export default function ReturnsPage() {
  return <StaticPage slug={SLUG} />;
}
