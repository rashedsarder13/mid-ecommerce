"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveStoreSettingsAction } from "@/lib/actions/settings";
import CommonImageComponent from "@/components/common/CommonImageComponent";
import { useUploadImage } from "@/api_stores/mutations/useUploadImage";

type Props = { phone: string; email: string; address: string; logo: string; lowStockThreshold: number };

export function StoreSettingsForm(initial: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [phone, setPhone] = useState(initial.phone);
  const [email, setEmail] = useState(initial.email);
  const [address, setAddress] = useState(initial.address);
  const [logo, setLogo] = useState(initial.logo);
  const [threshold, setThreshold] = useState(String(initial.lowStockThreshold));
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const upload = useUploadImage("settings");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const lowStockThreshold = Number(threshold);
    if (threshold.trim() === "" || !Number.isInteger(lowStockThreshold) || lowStockThreshold < 0) {
      setError("Low-stock alert must be a whole number, 0 or more.");
      return;
    }
    startTransition(async () => {
      let logoPath = logo.trim();
      try {
        if (logoFile) logoPath = await upload.mutateAsync({ file: logoFile, previousPath: initial.logo });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Image upload failed.");
        return;
      }
      const result = await saveStoreSettingsAction({ phone, email, address, logo: logoPath, lowStockThreshold });
      if (!result.ok) {
        setError(result.error ?? "Failed to save settings.");
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  const inputClass =
    "w-full rounded-xl border border-sand px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand";

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6 max-w-2xl">
      <div className="surface rounded-2xl p-5 flex flex-col gap-4">
        <h2 className="font-display font-semibold text-lg">Contact & Logo</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Phone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Address</label>
          <input value={address} onChange={(e) => setAddress(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Logo</label>
          <CommonImageComponent fileName={logo} setImageFile={setLogoFile} onRemove={() => setLogo("")} />
        </div>
      </div>

      <div className="surface rounded-2xl p-5 flex flex-col gap-3">
        <h2 className="font-display font-semibold text-lg">Inventory</h2>
        <div>
          <label htmlFor="low-stock" className="block text-sm font-medium mb-1">
            Low-stock alert at
          </label>
          <input
            id="low-stock"
            type="number"
            min="0"
            step="1"
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
            className={`${inputClass} sm:w-40`}
          />
          <p className="mt-1 text-xs text-black/50">A SKU with this many units or fewer shows as low stock. You can set a different number for a single SKU on the Inventory page.</p>
        </div>
      </div>

      {error && (
        <p className="text-sm font-medium text-red-600" role="alert">
          {error}
        </p>
      )}
      {saved && <p className="text-sm font-medium text-green-700">Settings saved.</p>}

      <button
        type="submit"
        disabled={isPending}
        className="self-start bg-brand text-white font-semibold rounded-full px-6 py-2.5 hover:bg-brand-dark disabled:opacity-60"
      >
        {isPending ? "Saving..." : "Save Settings"}
      </button>
    </form>
  );
}
