import { StaticPage, staticPageMetadata } from "@/components/layout/StaticPage";

const SLUG = "privacy-policy"; // content managed under Admin → Pages

export function generateMetadata() {
  return staticPageMetadata(SLUG);
}

export default function PrivacyPage() {
  return <StaticPage slug={SLUG} />;
}
