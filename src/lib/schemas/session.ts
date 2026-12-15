import { z } from "zod";

export const sessionStatusSchema = z.enum(["waiting", "live", "paused", "ended"]);
export type SessionStatus = z.infer<typeof sessionStatusSchema>;

export type SessionState = {
  id: string;
  recap_id: string;
  status: SessionStatus;
  current_slide_index: number;
  current_step: number;
  version: number;
};

export const commandSchema = z.discriminatedUnion("action", [
  // from: 요청자가 화면에서 보고 있던 슬라이드. 두 어드민이 동시에 눌러도 한 칸만 이동하도록 목표를 절대값으로 계산한다.
  z.object({ action: z.literal("next"), from: z.number().int().min(0).optional() }),
  z.object({ action: z.literal("prev"), from: z.number().int().min(0).optional() }),
  z.object({ action: z.literal("goto"), slideIndex: z.number().int().min(0), step: z.number().int().min(0).optional() }),
  z.object({ action: z.literal("status"), status: sessionStatusSchema }),
]);
export type Command = z.infer<typeof commandSchema>;
