import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("../sentry.server.config");
  if (process.env.NEXT_RUNTIME === "edge") await import("../sentry.edge.config");
}

// 서버 컴포넌트·라우트·서버 액션에서 던져진 오류를 Sentry로 전달
export const onRequestError = Sentry.captureRequestError;
