import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/auth";
import { getSlidesWithNotes } from "@/lib/data";
import type { SessionState } from "@/lib/schemas/session";
import { ControlPanel } from "@/components/admin/ControlPanel";

export const dynamic = "force-dynamic";

export default async function LivePage() {
  const db = await createClient();
  const { data } = await db
    .from("sessions")
    .select("id, recap_id, status, current_slide_index, current_step, version")
    .neq("status", "ended")
    .maybeSingle();

  if (!data) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-zinc-400">진행 중인 세션이 없습니다</p>
        <Link href="/admin" className="rounded-lg bg-white px-5 py-3 font-semibold text-black">리캡 선택하기</Link>
      </main>
    );
  }
  const session = data as SessionState;
  const [slides, user] = await Promise.all([getSlidesWithNotes(session.recap_id), getAdminUser()]);
  const me = user?.email?.split("@")[0] ?? "어드민";
  return <ControlPanel key={session.id} initial={session} slides={slides} me={me} />;
}
