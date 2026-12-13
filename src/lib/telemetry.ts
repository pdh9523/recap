import * as Sentry from "@sentry/nextjs";
import { faro } from "@grafana/faro-web-sdk";

/**
 * 관측 이벤트 헬퍼 (브라우저 전용).
 * 개인정보는 넣지 않는다. 연결 상태처럼 운영에 필요한 값만 기록한다.
 */
export function trackEvent(name: string, attributes: Record<string, string> = {}) {
  Sentry.addBreadcrumb({ category: "recap", message: name, data: attributes, level: "info" });
  try {
    faro.api?.pushEvent(name, attributes);
  } catch {
    // Faro 미초기화(로컬 등) 시 무시
  }
}

/** 실시간 연결 문제처럼 "오류는 아니지만 알아야 하는" 상황 */
export function reportWarning(message: string, attributes: Record<string, string> = {}) {
  Sentry.captureMessage(message, { level: "warning", extra: attributes });
  trackEvent(message, attributes);
}
