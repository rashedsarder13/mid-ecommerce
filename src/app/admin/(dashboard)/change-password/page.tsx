import { ChangePasswordForm } from "@/components/admin/ChangePasswordForm";

export const metadata = { title: "Change Password — Admin" };

export default function ChangePasswordPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Change Password</h1>
        <p className="text-sm text-black/50 mt-1">Update the password you use to sign in to the admin panel.</p>
      </div>
      <ChangePasswordForm />
    </div>
  );
}
