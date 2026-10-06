import { unstable_rethrow } from "next/navigation";
import { ApiError, adminApi } from "@/lib/server/api";
import { ChatAlertsToggle } from "@/components/chat/ChatAlertsToggle";
import { ChatInbox } from "@/components/chat/ChatInbox";

export const metadata = { title: "Live Chat — Admin" };

export default async function AdminChatPage() {
  // Checks the session on the server, so an expired one follows the usual refresh / sign-in path before the inbox
  // (which then talks to the API from the browser) is shown. It also reveals a missing migration.
  let missingTables = false;
  try {
    await adminApi("/admin-app/chat/unread-count");
  } catch (err) {
    unstable_rethrow(err); // an expired session redirects
    if (err instanceof ApiError && err.status >= 500) missingTables = true;
    else throw err;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Live Chat</h1>
        {!missingTables && <ChatAlertsToggle />}
      </div>
      {missingTables ? (
        <div className="surface rounded-2xl p-6 text-sm text-black/70" role="alert">
          <p className="font-semibold text-ink">Live chat isn&apos;t ready yet.</p>
          <p className="mt-1">
            If you haven&apos;t yet, run <code className="rounded bg-sand px-1.5 py-0.5 text-xs">npm run db:migrate</code> once to create the
            chat tables, then reload this page (see <code className="rounded bg-sand px-1.5 py-0.5 text-xs">docs/CHAT.md</code>). If you have,
            check that the database is reachable.
          </p>
        </div>
      ) : (
        <ChatInbox />
      )}
    </div>
  );
}
