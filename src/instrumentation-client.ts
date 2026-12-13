import * as Sentry from "@sentry/nextjs";
import { getWebInstrumentations, initializeFaro } from "@grafana/faro-web-sdk";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
Sentry.init({
  dsn,
  enabled: !!dsn,
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
  tracesSampleRate: 0.2,
  dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
});

// Grafana Cloud Frontend Observability (Faro): 웹 바이탈, 브라우저 오류, 커스텀 이벤트
const faroUrl = process.env.NEXT_PUBLIC_FARO_URL;
if (faroUrl && typeof window !== "undefined") {
  initializeFaro({
    url: faroUrl,
    app: { name: "recap", environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV },
    instrumentations: [...getWebInstrumentations({ captureConsole: false })],
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
