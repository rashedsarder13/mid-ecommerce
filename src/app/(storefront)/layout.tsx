import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { HideOnRoutes } from "@/components/layout/HideOnRoutes";
import { CartDrawer } from "@/components/layout/CartDrawer";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { ChatLauncher } from "@/components/chat/ChatLauncher";
import { getStoreSettingsSafe } from "@/lib/repository";

// Pages read live data from the database, so they render per request (reads are cached briefly + tagged).
export const dynamic = "force-dynamic";

export default async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  // The chat offers a "call us" fallback with the store's phone number (cached for 60 s like the other storefront reads).
  const { phone } = await getStoreSettingsSafe();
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
      <ChatLauncher phone={phone} />
    </>
  );
}
