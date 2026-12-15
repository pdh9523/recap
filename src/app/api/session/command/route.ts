import { NextResponse } from "next/server";
import { getAdminUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { commandSchema, type Command } from "@/lib/schemas/session";

type Row = { id: string; status: string; current_slide_index: number; started_at: string | null };

/** 어드민 명령: 현재 진행 중인 세션의 상태를 갱신한다. */
export async function POST(request: Request) {
  if (!(await getAdminUser())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid command" }, { status: 400 });

  const db = createAdminClient();
  const { data: session } = await db
    .from("sessions")
    .select("id, recap_id, status, current_slide_index, started_at")
    .neq("status", "ended")
    .maybeSingle();
  if (!session) return NextResponse.json({ error: "no active session" }, { status: 404 });

  const { count } = await db.from("slides").select("id", { count: "exact", head: true }).eq("recap_id", session.recap_id);
  const last = Math.max((count ?? 1) - 1, 0);

  const patch = buildPatch(parsed.data, session as Row, last);
  if ("error" in patch) return NextResponse.json({ error: patch.error }, { status: 409 });

  // 공동 진행: 같은 슬라이드로의 중복 이동(두 어드민이 동시에 "다음")은 상태를 또 올리지 않는다
  if (isNoopMove(parsed.data, patch, session as Row)) {
    const { data: cur } = await db.from("sessions").select("id, recap_id, status, current_slide_index, current_step, version").eq("id", session.id).single();
    return NextResponse.json(cur);
  }

  const { data, error } = await db
    .from("sessions")
    .update(patch)
    .eq("id", session.id)
    .select("id, recap_id, status, current_slide_index, current_step, version")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

function buildPatch(cmd: Command, s: Row, last: number): Record<string, unknown> {
  const clamp = (n: number) => Math.min(Math.max(n, 0), last);
  const moveTo = (index: number) => ({ current_slide_index: index, current_step: 0 });
  switch (cmd.action) {
    case "next":
      // 오래된 화면에서 온 요청이 진행을 되돌리지 않도록, 현재 위치보다 뒤로 가는 목표는 무시(no-op)한다
      return moveTo(Math.max(clamp((cmd.from ?? s.current_slide_index) + 1), s.current_slide_index));
    case "prev":
      return moveTo(Math.min(clamp((cmd.from ?? s.current_slide_index) - 1), s.current_slide_index));
    case "goto":
      return { current_slide_index: clamp(cmd.slideIndex), current_step: cmd.step ?? 0 };
    case "status": {
      const patch: Record<string, unknown> = { status: cmd.status };
      if (cmd.status === "live" && !s.started_at) patch.started_at = new Date().toISOString();
      if (cmd.status === "ended") patch.ended_at = new Date().toISOString();
      return patch;
    }
  }
}

function isNoopMove(cmd: Command, patch: Record<string, unknown>, s: Row) {
  return (cmd.action === "next" || cmd.action === "prev") && patch.current_slide_index === s.current_slide_index;
}
