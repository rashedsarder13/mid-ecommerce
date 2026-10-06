import { BRAND } from "@/lib/brand";

/**
 * Policy pages whose content is managed under Admin → Pages and stored with the `pages`
 * API. Slugs match what the API generates from the page name ("Shipping Policy" → "shipping-policy").
 * Until a page is saved, the storefront shows its default copy, which is also the editor's starting text.
 */
export type PolicyPage = {
  slug: string;
  title: string;
  /** Storefront route. */
  path: string;
  summary: string;
  defaultHtml: string;
};

export const POLICY_PAGES: PolicyPage[] = [
  {
    slug: "shipping-policy",
    title: "Shipping Policy",
    path: "/shipping",
    summary: "Delivery areas, charges and delivery times.",
    defaultHtml:
      "<p>We currently deliver across all 64 districts of Bangladesh with the following flat delivery charges:</p>" +
      "<ul><li>Inside Dhaka: BDT 80</li><li>Outside Dhaka: BDT 120</li></ul>" +
      "<p>Orders are typically dispatched within 1–2 business days and delivered within 2–5 business days depending on location.</p>" +
      "<p>Payment is collected via Cash on Delivery. You can inspect your parcel before paying the delivery agent.</p>",
  },
  {
    slug: "returns-policy",
    title: "Returns Policy",
    path: "/returns",
    summary: "Return window, conditions and refunds.",
    defaultHtml:
      "<p>We want you to love every skein. If your order arrives damaged, incorrect, or defective, you may request a replacement or refund within 7 days of delivery.</p>" +
      "<ul><li>Items must be unused and in their original packaging.</li>" +
      "<li>Contact our support team with your order reference and photos of the issue.</li>" +
      "<li>Approved returns are collected free of charge; refunds are processed within 5–7 business days.</li></ul>" +
      "<p>Custom-cut or clearance items are not eligible for return unless defective.</p>",
  },
  {
    slug: "privacy-policy",
    title: "Privacy Policy",
    path: "/privacy",
    summary: "What customer data is collected and how it is used.",
    defaultHtml:
      "<p>We collect only the information needed to process your order: your name, phone number, delivery address, and any order note.</p>" +
      "<p>This information is used solely to fulfil your order and is never sold to third parties. We do not require an account or store payment card details, since we accept Cash on Delivery only.</p>" +
      "<p>Wishlist and cart contents are stored locally in your browser and are not transmitted to our servers until you complete checkout.</p>",
  },
  {
    slug: "terms-of-service",
    title: "Terms of Service",
    path: "/terms",
    summary: "The terms customers agree to when shopping.",
    defaultHtml:
      "<p>By using this website and placing an order, you agree to these terms.</p>" +
      "<p>Product photos are for reference; colours may vary slightly between screens and dye lots. Prices and availability may change without notice.</p>" +
      `<p>All product names, images, and descriptions belong to ${BRAND.title} and may not be reproduced without permission.</p>`,
  },
];

export function getPolicyPage(slug: string): PolicyPage | undefined {
  return POLICY_PAGES.find((p) => p.slug === slug);
}
