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
  z.object({ action: z.literal("next") }),
  z.object({ action: z.literal("prev") }),
  z.object({ action: z.literal("goto"), slideIndex: z.number().int().min(0), step: z.number().int().min(0).optional() }),
  z.object({ action: z.literal("status"), status: sessionStatusSchema }),
]);
export type Command = z.infer<typeof commandSchema>;
