"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="ko">
      <body style={{ background: "#241c1e", color: "#f5efe6", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ maxWidth: 430, margin: "0 auto", minHeight: "100dvh", display: "flex", flexDirection: "column", justifyContent: "center", gap: 16, padding: 32 }}>
          <p style={{ fontSize: 24, fontWeight: 800 }}>문제가 생겼어요</p>
          <button onClick={reset} style={{ padding: "12px 16px", borderRadius: 8, background: "#f5efe6", color: "#241c1e", fontWeight: 700, border: 0 }}>
            다시 시도
          </button>
        </main>
      </body>
    </html>
  );
}
