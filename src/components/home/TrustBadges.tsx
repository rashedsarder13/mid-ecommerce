import { Banknote, RotateCcw, ShieldCheck, Truck, LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  banknote: Banknote,
  truck: Truck,
  "rotate-ccw": RotateCcw,
  "shield-check": ShieldCheck,
};

const BADGES = [
  { icon: "banknote", label: "Cash on Delivery" },
  { icon: "truck", label: "Delivery Across Bangladesh" },
  { icon: "rotate-ccw", label: "7-Day Easy Returns" },
  { icon: "shield-check", label: "Quality Checked Yarn" },
];

export function TrustBadges() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
      {BADGES.map((badge) => {
        const Icon = ICONS[badge.icon] ?? ShieldCheck;
        return (
          <div
            key={badge.label}
            className="flex flex-col items-center text-center gap-2 surface surface-interactive rounded-xl p-4"
          >
            <span className="flex items-center justify-center h-11 w-11 rounded-full bg-brand/10">
              <Icon className="text-brand" size={22} />
            </span>
            <span className="text-xs sm:text-sm font-medium">{badge.label}</span>
          </div>
        );
      })}
    </div>
  );
}
