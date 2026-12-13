"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import type { Command, SessionState, SessionStatus } from "@/lib/schemas/session";
import { slideSummary, type Slide } from "@/lib/schemas/slide";
import { SlideView } from "@/components/slides/SlideView";
import { SlideStage } from "@/components/slides/SlideStage";

const STATUS_LABEL: Record<SessionStatus, string> = { waiting: "대기 중", live: "상영 중", paused: "일시정지", ended: "종료" };

export function ControlPanel({ initial, slides }: { initial: SessionState; slides: Slide[] }) {
  const router = useRouter();
  const [session, setSession] = useState(initial);
  const [viewers, setViewers] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const versionRef = useRef(initial.version);

  const apply = useCallback((next: SessionState) => {
    if (next.version >= versionRef.current) {
      versionRef.current = next.version;
      setSession(next);
    }
  }, []);

  const send = useCallback(
    async (cmd: Command) => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch("/api/session/command", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cmd) });
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "요청 실패");
        apply(await res.json());
      } catch (e) {
        setError(e instanceof Error ? e.message : "요청 실패");
      } finally {
        setBusy(false);
      }
    },
    [apply],
  );

  // 접속자 수(Presence, 관찰만) + 상태 변경 구독
  useEffect(() => {
    const supabase = createClient();
    const presence = supabase.channel("viewers");
    presence.on("presence", { event: "sync" }, () => setViewers(Object.keys(presence.presenceState()).length)).subscribe();
    const sync = supabase
      .channel("admin-sessions")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "sessions", filter: `id=eq.${initial.id}` }, (p) => apply(p.new as SessionState))
      .subscribe();
    return () => {
      supabase.removeChannel(presence);
      supabase.removeChannel(sync);
    };
  }, [initial.id, apply]);

  // 키보드 단축키
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.key === "ArrowRight" || e.key === " ") send({ action: "next" });
      if (e.key === "ArrowLeft") send({ action: "prev" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [send]);

  const idx = session.current_slide_index;
  const current = slides[idx];
  const next = slides[idx + 1];
  const ended = session.status === "ended";

  if (ended) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-zinc-400">세션이 종료되었습니다</p>
        <button onClick={() => router.replace("/admin")} className="rounded-lg bg-white px-5 py-3 font-semibold text-black">목록으로</button>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between text-sm">
        <Link href="/admin" className="text-zinc-500">← 목록</Link>
        <span className="text-zinc-400">접속 {viewers}명 · {STATUS_LABEL[session.status]}</span>
      </header>

      {/* 큐시트: 지금 슬라이드의 대본 */}
      <section className="flex min-h-40 flex-col gap-2 rounded-2xl bg-zinc-900 p-4 ring-1 ring-zinc-800">
        <p className="flex items-center justify-between text-xs text-zinc-500">
          <span>
            지금 · {idx + 1}/{slides.length}
          </span>
          <span className="max-w-[60%] truncate">{current ? slideSummary(current.content) : ""}</span>
        </p>
        {current?.notes ? (
          <p className="whitespace-pre-line text-lg leading-relaxed">{current.notes}</p>
        ) : (
          <p className="text-sm text-zinc-600">이 슬라이드에는 대본이 없습니다</p>
        )}
      </section>

      {/* 다음 슬라이드 미리 보기 */}
      <section className="flex gap-3 rounded-2xl bg-zinc-950 p-3 ring-1 ring-zinc-800">
        {/* 실제 크기(360×560)로 그린 뒤 축소: 뷰어와 같은 모습의 썸네일 */}
        <div className="relative h-[140px] w-[90px] shrink-0 overflow-hidden rounded-lg ring-1 ring-zinc-800" aria-label="현재 화면">
          <SlideStage index={idx} className="absolute left-0 top-0 h-[560px] w-[360px] origin-top-left scale-25">
            {current && <SlideView content={current.content} />}
          </SlideStage>
        </div>
        <div className="min-w-0 flex-1 text-sm">
          <p className="text-xs text-zinc-500">다음</p>
          {next ? (
            <>
              <p className="truncate font-medium">
                {idx + 2}. {slideSummary(next.content)}
              </p>
              {next.notes && <p className="mt-1 line-clamp-3 whitespace-pre-line text-zinc-400">{next.notes}</p>}
            </>
          ) : (
            <p className="text-zinc-500">마지막 슬라이드입니다</p>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2">
        <button disabled={busy || idx === 0} onClick={() => send({ action: "prev" })} className="rounded-xl bg-zinc-900 py-4 text-lg ring-1 ring-zinc-800 disabled:opacity-30 active:bg-zinc-800">← 이전</button>
        <button disabled={busy || idx >= slides.length - 1} onClick={() => send({ action: "next" })} className="rounded-xl bg-white py-4 text-lg font-semibold text-black disabled:opacity-30">다음 →</button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {session.status === "live" ? (
          <button disabled={busy} onClick={() => send({ action: "status", status: "paused" })} className="rounded-lg bg-zinc-900 py-3 text-sm ring-1 ring-zinc-800">일시정지</button>
        ) : (
          <button disabled={busy} onClick={() => send({ action: "status", status: "live" })} className="rounded-lg bg-emerald-500 py-3 text-sm font-semibold text-black">{session.status === "waiting" ? "상영 시작" : "재개"}</button>
        )}
        <button
          disabled={busy}
          onClick={() => confirm("세션을 종료할까요? 다시 시작할 수 없습니다.") && send({ action: "status", status: "ended" })}
          className="rounded-lg py-3 text-sm text-red-400 ring-1 ring-red-400/40"
        >
          종료
        </button>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <ol className="flex gap-2 overflow-x-auto pb-1">
        {slides.map((s, i) => (
          <li key={s.id}>
            <button
              onClick={() => send({ action: "goto", slideIndex: i })}
              className={`flex h-14 w-14 items-center justify-center rounded-lg text-sm ring-1 ${i === idx ? "bg-white text-black ring-white" : "bg-zinc-900 text-zinc-400 ring-zinc-800"}`}
            >
              {i + 1}
            </button>
          </li>
        ))}
      </ol>
    </main>
  );
}
