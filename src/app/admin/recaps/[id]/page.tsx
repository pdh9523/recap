import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { slideContentSchema, type Slide } from "@/lib/schemas/slide";
import { addSlide, deleteRecap, startSession } from "../../actions";
import { RecapTitle } from "@/components/admin/RecapTitle";
import { SlideEditor } from "@/components/admin/SlideEditor";

export const dynamic = "force-dynamic";

export default async function RecapEditor({ params }: PageProps<"/admin/recaps/[id]">) {
  const { id } = await params;
  const db = await createClient();
  const { data: recap } = await db.from("recaps").select("id, title").eq("id", id).maybeSingle();
  if (!recap) notFound();
  const { data } = await db.from("slides").select("id, position, content, notes").eq("recap_id", id).order("position");
  const slides: Slide[] = (data ?? []).flatMap((r) => {
    const p = slideContentSchema.safeParse(r.content);
    return p.success ? [{ id: r.id, position: r.position, content: p.data, notes: r.notes }] : [];
  });

  return (
    <main className="flex flex-1 flex-col gap-5 p-5 pb-24">
      <Link href="/admin" className="text-sm text-zinc-500">← 목록</Link>
      <RecapTitle id={recap.id} title={recap.title} />

      <div className="flex flex-col gap-4">
        {slides.map((s, i) => (
          <SlideEditor key={`${s.id}:${JSON.stringify(s.content)}:${s.notes}`} recapId={id} slide={s} index={i} total={slides.length} />
        ))}
        {!slides.length && <p className="text-center text-sm text-zinc-500">슬라이드를 추가하세요</p>}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {(["title", "text", "image", "stat", "ranking"] as const).map((t) => (
          <form key={t} action={addSlide.bind(null, id, t)} className={t === "ranking" ? "col-span-2" : ""}>
            <button className="w-full rounded-lg bg-zinc-900 py-3 text-sm ring-1 ring-zinc-800 active:bg-zinc-800">
              + {{ title: "제목", text: "텍스트", image: "이미지", stat: "통계", ranking: "랭킹" }[t]}
            </button>
          </form>
        ))}
      </div>

      <div className="fixed inset-x-0 bottom-0 mx-auto flex w-full max-w-[430px] gap-2 border-t border-zinc-800 bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <form action={deleteRecap.bind(null, id)}>
          <button className="rounded-lg px-4 py-3 text-sm text-red-400 ring-1 ring-red-400/40">삭제</button>
        </form>
        <form action={startSession.bind(null, id)} className="flex-1">
          <button className="w-full rounded-lg bg-white py-3 font-semibold text-black">상영 시작</button>
        </form>
      </div>
    </main>
  );
}
