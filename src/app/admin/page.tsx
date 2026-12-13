import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createRecap } from "./actions";
import { LogoutButton } from "@/components/admin/LogoutButton";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const db = await createClient();
  const [{ data: recaps }, { data: active }] = await Promise.all([
    db.from("recaps").select("id, title, updated_at").order("updated_at", { ascending: false }),
    db.from("sessions").select("id, status").neq("status", "ended").maybeSingle(),
  ]);

  return (
    <main className="flex flex-1 flex-col gap-6 p-5">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Recap 어드민</h1>
        <LogoutButton />
      </header>

      {active && (
        <Link href="/admin/live" className="rounded-xl bg-emerald-500/15 p-4 ring-1 ring-emerald-500/40">
          <p className="text-sm text-emerald-300">진행 중인 세션 · {active.status}</p>
          <p className="font-semibold">컨트롤 패널 열기 →</p>
        </Link>
      )}

      <form action={createRecap} className="flex gap-2">
        <input name="title" placeholder="새 리캡 제목" className="min-w-0 flex-1 rounded-lg bg-zinc-900 px-4 py-3 outline-none ring-1 ring-zinc-800 focus:ring-zinc-500" />
        <button className="rounded-lg bg-white px-4 font-semibold text-black">만들기</button>
      </form>

      <ul className="flex flex-col gap-2">
        {(recaps ?? []).map((r) => (
          <li key={r.id}>
            <Link href={`/admin/recaps/${r.id}`} className="block rounded-xl bg-zinc-900 p-4 ring-1 ring-zinc-800 active:bg-zinc-800">
              <p className="font-semibold">{r.title}</p>
              <p className="text-xs text-zinc-500">{new Date(r.updated_at).toLocaleString("ko-KR")}</p>
            </Link>
          </li>
        ))}
        {!recaps?.length && <p className="text-center text-sm text-zinc-500">아직 리캡이 없습니다</p>}
      </ul>
    </main>
  );
}
