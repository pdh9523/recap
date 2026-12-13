import { createClient } from "@/lib/supabase/server";
import { slideContentSchema, type Slide } from "@/lib/schemas/slide";
import type { SessionState } from "@/lib/schemas/session";

const SESSION_COLUMNS = "id, recap_id, status, current_slide_index, current_step, version";

/** 진행 중(ended가 아닌) 세션. 동시에 1개만 존재한다. */
export async function getActiveSession(): Promise<SessionState | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("sessions")
    .select(SESSION_COLUMNS)
    .neq("status", "ended")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as SessionState | null) ?? null;
}

/** 뷰어용: 진행 대본(notes)은 절대 조회하지 않는다. (anon은 컬럼 권한도 없음) */
export async function getSlides(recapId: string): Promise<Slide[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("slides").select("id, position, content").eq("recap_id", recapId).order("position");
  return (data ?? []).flatMap((row) => {
    const parsed = slideContentSchema.safeParse(row.content);
    return parsed.success ? [{ id: row.id, position: row.position, content: parsed.data, notes: "" }] : [];
  });
}

/** 어드민용: 진행 대본 포함. 어드민 로그인 상태에서만 notes가 반환된다. */
export async function getSlidesWithNotes(recapId: string): Promise<Slide[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("slides").select("id, position, content, notes").eq("recap_id", recapId).order("position");
  return (data ?? []).flatMap((row) => {
    const parsed = slideContentSchema.safeParse(row.content);
    return parsed.success ? [{ id: row.id, position: row.position, content: parsed.data, notes: row.notes ?? "" }] : [];
  });
}

export async function getRecapTitle(recapId: string): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.from("recaps").select("title").eq("id", recapId).maybeSingle();
  return data?.title ?? "";
}
