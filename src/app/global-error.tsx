"use client";

import { useEffect } from "react";

export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
          background: "#f7f4ee",
          color: "#1b1e33",
          textAlign: "center",
          padding: 16,
        }}
      >
        <div>
          <h1 style={{ fontSize: 28, margin: "0 0 12px" }}>Something went wrong</h1>
          <p style={{ margin: "0 0 24px", color: "#4b4f6b" }}>An unexpected error occurred. Please try again.</p>
          <button
            onClick={() => retry()}
            style={{ background: "#2f3c8f", color: "#fff", border: 0, borderRadius: 999, padding: "10px 22px", fontSize: 16, cursor: "pointer" }}
          >
            Try again
          </button>
          <p style={{ marginTop: 20 }}>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ color: "#2f3c8f" }}>
              Go to homepage
            </a>
          </p>
          {error.digest && <p style={{ fontSize: 12, color: "#6b6f8a" }}>Error reference: {error.digest}</p>}
        </div>
      </body>
    </html>
  );
}
