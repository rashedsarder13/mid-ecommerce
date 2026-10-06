import { StaticPage, staticPageMetadata } from "@/components/layout/StaticPage";

const SLUG = "terms-of-service"; // content managed under Admin → Pages

export function generateMetadata() {
  return staticPageMetadata(SLUG);
}

export default function TermsPage() {
  return <StaticPage slug={SLUG} />;
}
