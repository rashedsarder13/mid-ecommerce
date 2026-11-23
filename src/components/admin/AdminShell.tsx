"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  FolderTree,
  GalleryHorizontal,
  Layers,
  LayoutTemplate,
  ClipboardList,
  FileText,
  Settings,
  LogOut,
  ExternalLink,
  Users,
  KeyRound,
  MessageCircle,
  Boxes,
  Truck,
  Tag,
} from "lucide-react";
import { useState } from "react";
import { logoutAction } from "@/lib/actions/auth";
import { Logo } from "@/components/ui/Logo";
import { AnimatedMenuButton } from "@/components/ui/AnimatedMenuButton";
import { SessionKeeper } from "@/components/admin/SessionKeeper";
import { useChatUnread } from "@/components/chat/useChatUnread";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/categories", label: "Categories", icon: FolderTree },
  { href: "/admin/variants", label: "Variants", icon: Layers },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/inventory", label: "Inventory", icon: Boxes },
  { href: "/admin/labels", label: "Barcode Labels", icon: Tag },
  { href: "/admin/orders", label: "Orders", icon: ClipboardList },
  { href: "/admin/shipments", label: "Shipments", icon: Truck },
  { href: "/admin/chat", label: "Live Chat", icon: MessageCircle },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/home-sections", label: "Home Sections", icon: LayoutTemplate },
  { href: "/admin/hero-slides", label: "Hero Slides", icon: GalleryHorizontal },
  { href: "/admin/pages", label: "Pages", icon: FileText },
  { href: "/admin/settings", label: "Store Settings", icon: Settings },
];

function NavLinks({
  activePath,
  onNavigate,
  chatUnread,
}: {
  activePath: string;
  onNavigate: (href: string) => void;
  chatUnread: number;
}) {
  return (
    <nav className="flex flex-col gap-1">
      {NAV.map((item) => {
        const active = item.href === "/admin" ? activePath === "/admin" : activePath.startsWith(item.href);
        const Icon = item.icon;
        const badge = item.href === "/admin/chat" ? chatUnread : 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => onNavigate(item.href)}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
              active ? "bg-brand text-white shadow-md shadow-brand/20" : "text-black/70 hover:bg-sand"
            }`}
          >
            <Icon size={18} /> {item.label}
            {badge > 0 && (
              <span
                className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-gold px-1.5 text-[11px] font-bold leading-none text-ink"
                aria-label={`${badge} unread chat ${badge === 1 ? "message" : "messages"}`}
              >
                {badge > 99 ? "99+" : badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const chatUnread = useChatUnread();
  const [mobileOpen, setMobileOpen] = useState(false);
  // The clicked item lights up immediately; the URL catches up when navigation commits.
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setPendingHref(null);
  }
  const activePath = pendingHref ?? pathname;
  const navigate = (href: string) => {
    setMobileOpen(false);
    if (href !== pathname) setPendingHref(href);
  };

  return (
    <div className="min-h-screen flex">
      <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-white border-r border-black/5 p-5 gap-6 sticky top-0 h-screen self-start overflow-y-auto">
        <Logo className="h-11" priority />
        <NavLinks activePath={activePath} onNavigate={navigate} chatUnread={chatUnread} />
        <div className="mt-auto flex flex-col gap-2">
          <Link
            href="/"
            target="_blank"
            className="flex items-center gap-2 px-3 py-2 text-sm text-black/60 hover:bg-sand rounded-xl transition-colors"
          >
            <ExternalLink size={16} /> View Storefront
          </Link>
          <Link
            href="/admin/change-password"
            onClick={() => navigate("/admin/change-password")}
            className={`flex items-center gap-2 px-3 py-2 text-sm rounded-xl transition-colors ${
              activePath.startsWith("/admin/change-password") ? "bg-brand text-white" : "text-black/60 hover:bg-sand"
            }`}
          >
            <KeyRound size={16} /> Change Password
          </Link>
          <form action={logoutAction}>
            <button
              type="submit"
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-xl transition-colors"
            >
              <LogOut size={16} /> Log Out
            </button>
          </form>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden flex items-center justify-between surface !border-x-0 !border-t-0 px-4 py-3 sticky top-0 z-30">
          <Logo className="h-9" priority />
          <div className="relative">
            <AnimatedMenuButton open={mobileOpen} onClick={() => setMobileOpen((o) => !o)} label="admin menu" />
            {chatUnread > 0 && !mobileOpen && (
              <span className="pointer-events-none absolute right-1 top-1 size-2.5 rounded-full bg-gold ring-2 ring-white" aria-hidden="true" />
            )}
          </div>
        </header>

        <div className="fixed inset-0 z-50 lg:hidden pointer-events-none" aria-hidden={!mobileOpen}>
          <div
            className={`absolute inset-0 bg-ink/40 backdrop-blur-[2px] transition-opacity duration-300 ${
              mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0"
            }`}
            onClick={() => setMobileOpen(false)}
          />
          <div
            className={`absolute left-0 top-0 bottom-0 w-72 bg-white p-5 flex flex-col gap-6 overflow-y-auto shadow-2xl transition-transform duration-300 ease-out ${
              mobileOpen ? "translate-x-0 pointer-events-auto" : "-translate-x-full"
            }`}
          >
            <div className="flex items-center justify-between">
              <Logo className="h-9" />
              <AnimatedMenuButton open onClick={() => setMobileOpen(false)} label="admin menu" />
            </div>
            <NavLinks activePath={activePath} onNavigate={navigate} chatUnread={chatUnread} />
            <div className="mt-auto flex flex-col gap-2">
              <Link
                href="/"
                target="_blank"
                className="flex items-center gap-2 px-3 py-2 text-sm text-black/60 hover:bg-sand rounded-xl transition-colors"
              >
                <ExternalLink size={16} /> View Storefront
              </Link>
              <Link
                href="/admin/change-password"
                onClick={() => navigate("/admin/change-password")}
                className={`flex items-center gap-2 px-3 py-2 text-sm rounded-xl transition-colors ${
                  activePath.startsWith("/admin/change-password") ? "bg-brand text-white" : "text-black/60 hover:bg-sand"
                }`}
              >
                <KeyRound size={16} /> Change Password
              </Link>
              <form action={logoutAction}>
                <button
                  type="submit"
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                >
                  <LogOut size={16} /> Log Out
                </button>
              </form>
            </div>
          </div>
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 xl:px-10 w-full max-w-[1920px] mx-auto">{children}</main>
        <SessionKeeper />
      </div>
    </div>
  );
}
