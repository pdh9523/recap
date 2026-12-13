"use client";

import { useState, useTransition } from "react";
import { deleteSlide, moveSlide, updateSlide } from "@/app/admin/actions";
import { createClient } from "@/lib/supabase/browser";
import { resizeImage } from "@/lib/resize-image";
import type { Slide, SlideContent } from "@/lib/schemas/slide";
import { SlideView } from "@/components/slides/SlideView";
import { SlideStage } from "@/components/slides/SlideStage";
import { ValueInput } from "@/components/admin/ValueInput";

const TYPE_LABEL = { title: "제목", text: "텍스트", image: "이미지", stat: "통계", ranking: "랭킹" } as const;
const input = "min-w-0 rounded-lg bg-zinc-900 px-3 py-2.5 text-sm outline-none ring-1 ring-zinc-800 focus:ring-zinc-500";

export function SlideEditor({ recapId, slide, index, total }: { recapId: string; slide: Slide; index: number; total: number }) {
  const [content, setContent] = useState<SlideContent>(slide.content);
  const [notes, setNotes] = useState(slide.notes);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(content) !== JSON.stringify(slide.content) || notes !== slide.notes;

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
    await updateSlide(slide.id, recapId, next, notes);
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
        {content.type === "ranking" && (
          <>
            <input className={input} value={content.label} onChange={(e) => set({ label: e.target.value })} placeholder="제목 (예: 스피드런 TOP 5)" />

            <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-900 p-1 text-sm ring-1 ring-zinc-800">
              {(["count", "time"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setContent({ ...content, format: f })}
                  className={`rounded-md py-1.5 ${content.format === f ? "bg-white font-semibold text-black" : "text-zinc-400"}`}
                >
                  {f === "count" ? "개수" : "시간"}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <ValueInput
                key={`total-${content.format}`}
                className="flex-1"
                mode={content.format}
                value={content.total}
                allowEmpty
                onChange={(v) => setContent((c) => (c.type === "ranking" ? { ...c, total: v } : c))}
                placeholder={content.format === "time" ? "총합 (예: 12:30:00)" : "총합 (비우면 숨김)"}
              />
              {content.format === "count" && <input className={`${input} w-20 shrink-0`} value={content.unit} onChange={(e) => set({ unit: e.target.value })} placeholder="단위" />}
            </div>

            <div className="flex flex-col gap-2">
              {content.items.map((item, i) => {
                const update = (patch: Partial<typeof item>) =>
                  setContent((c) => (c.type === "ranking" ? { ...c, items: c.items.map((it, k) => (k === i ? { ...it, ...patch } : it)) } : c));
                return (
                  <div key={`${content.format}-${content.items.length}-${i}`} className="grid grid-cols-[1.25rem_minmax(0,1fr)_6.5rem_1.5rem] items-center gap-2">
                    <span className="text-center text-sm text-zinc-500">{i + 1}</span>
                    <input className={input} value={item.name} onChange={(e) => update({ name: e.target.value })} placeholder="이름" />
                    <ValueInput mode={content.format} value={item.value} onChange={(v) => update({ value: v ?? 0 })} placeholder={content.format === "time" ? "m:ss" : "값"} />
                    <button
                      type="button"
                      disabled={content.items.length <= 1}
                      onClick={() => setContent({ ...content, items: content.items.filter((_, k) => k !== i) })}
                      className="text-zinc-500 disabled:opacity-30"
                      aria-label={`${i + 1}위 삭제`}
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              disabled={content.items.length >= 10}
              onClick={() => setContent({ ...content, items: [...content.items, { name: "", value: 0 }] })}
              className="rounded-lg py-2 text-sm text-zinc-400 ring-1 ring-zinc-800 disabled:opacity-30"
            >
              + 항목 추가
            </button>

            <label className="flex items-center gap-2 text-sm text-zinc-400">
              <input type="checkbox" checked={content.showBars} onChange={(e) => setContent({ ...content, showBars: e.target.checked })} />
              막대 그래프 표시 {content.format === "time" && <span className="text-xs text-zinc-600">(스피드런은 끄는 걸 권장)</span>}
            </label>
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

      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-zinc-500">진행 대본 (큐시트) · 어드민에게만 보입니다</span>
        <textarea className={`${input} min-h-20`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="이 슬라이드에서 할 멘트, 큐 사인, 주의사항…" />
      </label>

      {error && <p className="text-sm text-red-400">{error}</p>}
      <button
        disabled={!dirty || pending}
        onClick={() => run(() => updateSlide(slide.id, recapId, content, notes))}
        className="rounded-lg bg-white py-2.5 text-sm font-semibold text-black disabled:opacity-30"
      >
        {pending ? "저장 중…" : dirty ? "저장" : "저장됨"}
      </button>
    </section>
  );
}
