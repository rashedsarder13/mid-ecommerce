"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminApi, actionError } from "@/lib/server/api";
import { requestIp } from "@/lib/server/client-ip";
import { REFRESH_COOKIE, backendLogin, clearSessionCookies, writeSessionCookies } from "@/lib/server/session";
import { logout } from "@/server/modules/auth";

export type LoginState = { error: string | null };

export async function loginAction(_prevState: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const redirectTo = String(formData.get("redirectTo") ?? "/admin");

  if (!email || !password) {
    return { error: "Please enter both email and password." };
  }

  let result;
  try {
    result = await backendLogin(email, password, await requestIp());
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Server misconfiguration." };
  }
  if (!result.ok) return { error: result.error };

  writeSessionCookies(await cookies(), result.tokens);

  redirect(redirectTo && redirectTo.startsWith("/admin") ? redirectTo : "/admin");
}

export type ChangePasswordState = { error: string | null };

export async function changePasswordAction(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const oldPassword = String(formData.get("oldPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (!oldPassword || !newPassword || !confirmPassword) return { error: "Please fill in all fields." };
  if (newPassword.length < 8) return { error: "New password must be at least 8 characters." };
  if (newPassword !== confirmPassword) return { error: "New passwords do not match." };
  if (newPassword === oldPassword) return { error: "New password must be different from the current one." };
  try {
    await adminApi("/admin-app/auth/change-password", { method: "PATCH", body: { oldPassword, newPassword } });
  } catch (err) {
    return { error: actionError(err, "Failed to change password.") };
  }
  // Changing the password revoked every refresh token, so this session can't be renewed — sign in again with the new password.
  clearSessionCookies(await cookies());
  redirect("/admin/login?passwordChanged=1");
}

export async function logoutAction() {
  const store = await cookies();
  const refreshToken = store.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    // Retire the refresh token server-side too, so a copy of the cookie cannot be replayed. Best effort:
    // signing out must work even if the database is unreachable.
    try {
      await logout(refreshToken);
    } catch {
      /* ignore */
    }
  }
  clearSessionCookies(store);
  redirect("/admin/login");
}
