export const fmtCount = (n: number) => n.toLocaleString("ko-KR");

/** 초 → "m:ss" / "h:mm:ss" (소수 초가 있으면 ".cc" 추가). 스피드런 기록 등에 사용. */
export function formatDuration(totalSeconds: number): string {
  const centis = Math.round(totalSeconds * 100);
  const cs = centis % 100;
  const whole = Math.floor(centis / 100);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const ss = String(s).padStart(2, "0") + (cs ? `.${String(cs).padStart(2, "0")}` : "");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** "1:23:45" / "12:34.56" / "90"(초) → 초. 해석할 수 없으면 null. */
export function parseDuration(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const parts = t.split(":");
  if (parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.length > 1 && nums.slice(1).some((n) => n >= 60)) return null;
  return nums.reduce((acc, n) => acc * 60 + n, 0);
}
