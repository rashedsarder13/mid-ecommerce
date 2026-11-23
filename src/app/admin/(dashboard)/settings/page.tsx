import { getAdminStoreSettings } from "@/lib/repository";
import { StoreSettingsForm } from "@/components/admin/StoreSettingsForm";

export const metadata = { title: "Store Settings — Admin" };

export default async function AdminSettingsPage() {
  const settings = await getAdminStoreSettings();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-2xl font-semibold">Store Settings</h1>
      <StoreSettingsForm phone={settings.phone} email={settings.email} address={settings.address} logo={settings.logo} lowStockThreshold={settings.lowStockThreshold} />
    </div>
  );
}
