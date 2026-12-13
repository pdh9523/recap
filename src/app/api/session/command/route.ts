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
  switch (cmd.action) {
    case "next":
      return { current_slide_index: clamp(s.current_slide_index + 1), current_step: 0 };
    case "prev":
      return { current_slide_index: clamp(s.current_slide_index - 1), current_step: 0 };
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
