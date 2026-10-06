import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { HideOnRoutes } from "@/components/layout/HideOnRoutes";
import { CartDrawer } from "@/components/layout/CartDrawer";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { TawkChat } from "@/components/layout/TawkChat";

// Pages read live data from the backend API, so they render per request (fetches are cached briefly + tagged).
export const dynamic = "force-dynamic";

export default async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="flex-1">{children}</main>
      {/* Checkout stays focused: no footer there. */}
      <HideOnRoutes prefixes={["/checkout"]}>
        <Footer />
      </HideOnRoutes>
      <MobileBottomNav />
      <CartDrawer />
      <TawkChat />
    </>
  );
}
