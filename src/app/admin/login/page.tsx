import { CheckCircle2 } from "lucide-react";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { Logo } from "@/components/ui/Logo";

export const metadata = { title: "Admin Login" };

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; passwordChanged?: string }>;
}) {
  const params = await searchParams;

  return (
    <div className="min-h-screen flex items-center justify-center bg-cream px-4 py-12">
      <div className="w-full max-w-sm surface rounded-2xl p-7">
        <div className="flex flex-col items-center mb-6">
          <Logo className="h-12 mb-3" priority />
          <h1 className="font-display text-xl font-semibold">Admin Login</h1>
          <p className="text-sm text-black/50">Sign in to manage your store</p>
        </div>
        {params.passwordChanged === "1" && (
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-green-50 text-green-800 ring-1 ring-inset ring-green-200 px-4 py-3 text-sm" role="status">
            <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
            <span>Password changed. Please log in with your new password.</span>
          </div>
        )}
        <AdminLoginForm redirectTo={params.from ?? "/admin"} />
      </div>
    </div>
  );
}
