/**
 * 슬라이드 배경 팔레트 (롯데 레드 중심, 톤 다운).
 * 슬라이드 순서대로 순환하며, 모든 배경은 본문색 대비 4.5:1 이상.
 */
export const SLIDE_COLORS = [
  "#9E1B24", // 롯데 레드 (메인)
  "#241C1E", // 차콜
  "#5C1820", // 버건디
  "#2E2527", // 웜 그라파이트
  "#7D2A24", // 브릭
  "#2B0F13", // 다크 와인
] as const;

export const INK = "#F5EFE6"; // 본문
export const INK_MUTED = "#CFC4B8"; // 보조 텍스트
export const ACCENT = "#E8C27A"; // 골드 포인트

export function slideColor(index: number) {
  return SLIDE_COLORS[((index % SLIDE_COLORS.length) + SLIDE_COLORS.length) % SLIDE_COLORS.length];
}
