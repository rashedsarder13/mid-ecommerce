import type { Metadata } from "next";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { DialogHost } from "@/components/ui/DialogHost";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: { absolute: `Admin — ${BRAND.name}` },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-cream print:bg-white">
      <QueryProvider>
        {children}
        <DialogHost />
      </QueryProvider>
    </div>
  );
}
