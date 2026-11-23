import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { getStoreSettingsSafe, listCategoriesSafe } from "@/lib/repository";
import { Logo } from "@/components/ui/Logo";
import { BRAND } from "@/lib/brand";

export async function Footer() {
  const [settings, categories] = await Promise.all([getStoreSettingsSafe(), listCategoriesSafe()]);

  return (
    <footer className="bg-charcoal text-white/90 mt-16">
      <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
        <div>
          <Logo inverted className="h-12 mb-3" />
          <p className="text-sm text-white/70 leading-relaxed">{BRAND.about}</p>
          <p className="mt-3 font-display text-sm italic text-gold/90">{BRAND.slogan}</p>
        </div>

        <div>
          <h3 className="font-display font-semibold mb-3 text-gold">Shop</h3>
          <ul className="space-y-2 text-sm text-white/70">
            <li>
              <Link href="/products" className="hover:text-white">
                All Products
              </Link>
            </li>
            {categories.slice(0, 5).map((c) => (
              <li key={c.id}>
                <Link href={`/categories/${c.slug}`} className="hover:text-white">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-display font-semibold mb-3 text-gold">Customer Service</h3>
          <ul className="space-y-2 text-sm text-white/70">
            <li>
              <Link href="/track-order" className="hover:text-white">
                Track Your Order
              </Link>
            </li>
            <li>
              <Link href="/shipping" className="hover:text-white">
                Shipping Policy
              </Link>
            </li>
            <li>
              <Link href="/returns" className="hover:text-white">
                Returns Policy
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:text-white">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-white">
                Terms of Service
              </Link>
            </li>
            <li>
              <Link href="/wishlist" className="hover:text-white">
                Wishlist
              </Link>
            </li>
            <li>
              <Link href="/cart" className="hover:text-white">
                Cart
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-display font-semibold mb-3 text-gold">Contact</h3>
          {settings.phone || settings.email || settings.address ? (
            <ul className="space-y-3 text-sm text-white/70">
              {settings.phone && (
                <li className="flex items-start gap-2">
                  <Phone size={16} className="mt-0.5 shrink-0" />
                  <a href={`tel:${settings.phone.replace(/s+/g, "")}`} className="hover:text-white">
                    {settings.phone}
                  </a>
                </li>
              )}
              {settings.email && (
                <li className="flex items-start gap-2">
                  <Mail size={16} className="mt-0.5 shrink-0" />
                  <a href={`mailto:${settings.email}`} className="hover:text-white">
                    {settings.email}
                  </a>
                </li>
              )}
              {settings.address && (
                <li className="flex items-start gap-2">
                  <MapPin size={16} className="mt-0.5 shrink-0" />
                  <span>{settings.address}</span>
                </li>
              )}
            </ul>
          ) : (
            <p className="text-sm text-white/50">Contact details are not available yet.</p>
          )}
        </div>
      </div>
      <div className="border-t border-white/10 py-4 pb-20 lg:pb-4 text-center text-xs text-white/50">
        © {new Date().getFullYear()} {BRAND.title}.
      </div>
    </footer>
  );
}
