import { z } from "zod";

export const slideContentSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("title"), title: z.string(), subtitle: z.string().optional() }),
  z.object({ type: z.literal("text"), heading: z.string().optional(), body: z.string() }),
  z.object({
    type: z.literal("image"),
    path: z.string(), // Storage 버킷 내 경로
    caption: z.string().optional(),
  }),
  z.object({
    type: z.literal("ranking"),
    label: z.string(), // 예: "가장 많이 들은 곡"
    total: z.number().nonnegative().optional(), // 총합 (선택)
    unit: z.string().default("개"),
    format: z.enum(["count", "time"]).default("count"), // time: 값을 초 단위 시간으로 표시
    showBars: z.boolean().default(true),
    items: z.array(z.object({ name: z.string(), value: z.number().nonnegative() })).min(1).max(10),
  }),
  z.object({
    type: z.literal("stat"),
    label: z.string(),
    value: z.string(),
    description: z.string().optional(),
  }),
]);

export type SlideContent = z.infer<typeof slideContentSchema>;
export type SlideType = SlideContent["type"];

/** DB 행 → 렌더 가능한 슬라이드 */
export type Slide = { id: string; position: number; content: SlideContent; notes: string };

/** 큐시트·썸네일용 한 줄 요약 */
export function slideSummary(c: SlideContent): string {
  switch (c.type) {
    case "title":
      return c.title;
    case "text":
      return c.heading || c.body.split("\n")[0];
    case "image":
      return c.caption || "사진";
    case "ranking":
      return c.label;
    case "stat":
      return `${c.label} ${c.value}`;
  }
}
