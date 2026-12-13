"use client";

import { useState, useTransition } from "react";
import { deleteSlide, moveSlide, updateSlide } from "@/app/admin/actions";
import { createClient } from "@/lib/supabase/browser";
import { resizeImage } from "@/lib/resize-image";
import type { Slide, SlideContent } from "@/lib/schemas/slide";
import { SlideView } from "@/components/slides/SlideView";
import { SlideStage } from "@/components/slides/SlideStage";

const TYPE_LABEL = { title: "제목", text: "텍스트", image: "이미지", stat: "통계" } as const;
const input = "w-full rounded-lg bg-zinc-900 px-3 py-2.5 text-sm outline-none ring-1 ring-zinc-800 focus:ring-zinc-500";

export function SlideEditor({ recapId, slide, index, total }: { recapId: string; slide: Slide; index: number; total: number }) {
  const [content, setContent] = useState<SlideContent>(slide.content);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(content) !== JSON.stringify(slide.content);

  const set = (patch: Record<string, string>) => setContent((c) => ({ ...c, ...patch }) as SlideContent);
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      setError(null);
      try {
        await fn();
      } catch (e) {
        setError(e instanceof Error ? e.message : "실패했습니다");
      }
    });

  async function upload(file: File) {
    const blob = await resizeImage(file);
    const path = `${recapId}/${crypto.randomUUID()}.webp`;
    const supabase = createClient();
    const { error } = await supabase.storage.from("slide-images").upload(path, blob, { contentType: "image/webp" });
    if (error) throw error;
    const old = content.type === "image" ? content.path : "";
    const next = { ...content, path } as SlideContent;
    setContent(next);
    await updateSlide(slide.id, recapId, next);
    if (old) await supabase.storage.from("slide-images").remove([old]);
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-zinc-950 p-3 ring-1 ring-zinc-800">
      <header className="flex items-center justify-between text-sm">
        <span className="text-zinc-400">
          {index + 1}. {TYPE_LABEL[content.type]}
        </span>
        <div className="flex gap-1">
          <button disabled={index === 0 || pending} onClick={() => run(() => moveSlide(slide.id, recapId, -1))} className="rounded px-2 py-1 text-zinc-400 disabled:opacity-30" aria-label="위로">↑</button>
          <button disabled={index === total - 1 || pending} onClick={() => run(() => moveSlide(slide.id, recapId, 1))} className="rounded px-2 py-1 text-zinc-400 disabled:opacity-30" aria-label="아래로">↓</button>
          <button disabled={pending} onClick={() => run(() => deleteSlide(slide.id, recapId))} className="rounded px-2 py-1 text-red-400" aria-label="삭제">삭제</button>
        </div>
      </header>

      {/* 미리보기: 뷰어와 같은 렌더러 */}
      <SlideStage index={index} className="aspect-[9/14] overflow-hidden rounded-xl ring-1 ring-zinc-800">
        <SlideView content={content} />
      </SlideStage>

      <div className="flex flex-col gap-2">
        {content.type === "title" && (
          <>
            <input className={input} value={content.title} onChange={(e) => set({ title: e.target.value })} placeholder="제목" />
            <input className={input} value={content.subtitle ?? ""} onChange={(e) => set({ subtitle: e.target.value })} placeholder="부제목" />
          </>
        )}
        {content.type === "text" && (
          <>
            <input className={input} value={content.heading ?? ""} onChange={(e) => set({ heading: e.target.value })} placeholder="소제목" />
            <textarea className={`${input} min-h-28`} value={content.body} onChange={(e) => set({ body: e.target.value })} placeholder="본문" />
          </>
        )}
        {content.type === "image" && (
          <>
            <label className="cursor-pointer rounded-lg bg-zinc-900 py-2.5 text-center text-sm ring-1 ring-zinc-800">
              {content.path ? "사진 교체" : "사진 업로드"}
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) run(() => upload(f));
                  e.target.value = "";
                }}
              />
            </label>
            <input className={input} value={content.caption ?? ""} onChange={(e) => set({ caption: e.target.value })} placeholder="캡션" />
          </>
        )}
        {content.type === "stat" && (
          <>
            <input className={input} value={content.label} onChange={(e) => set({ label: e.target.value })} placeholder="항목 이름" />
            <input className={input} value={content.value} onChange={(e) => set({ value: e.target.value })} placeholder="값 (예: 1,284)" />
            <input className={input} value={content.description ?? ""} onChange={(e) => set({ description: e.target.value })} placeholder="설명" />
          </>
        )}
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      <button
        disabled={!dirty || pending}
        onClick={() => run(() => updateSlide(slide.id, recapId, content))}
        className="rounded-lg bg-white py-2.5 text-sm font-semibold text-black disabled:opacity-30"
      >
        {pending ? "저장 중…" : dirty ? "저장" : "저장됨"}
      </button>
    </section>
  );
}
