import Link from "next/link";
import { Logo } from "@/components/ui/Logo";

export const metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-20 text-center flex-1 flex flex-col items-center justify-center">
      <Logo className="h-12 mb-8" />
      <h1 className="font-display text-7xl font-bold text-brand mb-2">404</h1>
      <h2 className="font-display text-2xl font-semibold mb-3">Page not found</h2>
      <p className="text-black/60 mb-8">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/" className="bg-brand text-white rounded-full px-5 py-2.5 font-medium hover:bg-brand-dark">
          Go to homepage
        </Link>
        <Link href="/products" className="surface rounded-full px-5 py-2.5 font-medium">
          Browse products
        </Link>
      </div>
    </div>
  );
}
