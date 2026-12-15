"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/browser";
import type { Command, SessionState, SessionStatus } from "@/lib/schemas/session";
import { slideSummary, type Slide } from "@/lib/schemas/slide";
import { SlideView } from "@/components/slides/SlideView";
import { SlideStage } from "@/components/slides/SlideStage";

const STATUS_LABEL: Record<SessionStatus, string> = { waiting: "대기 중", live: "상영 중", paused: "일시정지", ended: "종료" };

export function ControlPanel({ initial, slides, me }: { initial: SessionState; slides: Slide[]; me: string }) {
  const router = useRouter();
  const [session, setSession] = useState(initial);
  const [viewers, setViewers] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [peers, setPeers] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const coRef = useRef<RealtimeChannel | null>(null);
  const versionRef = useRef(initial.version);

  const indexRef = useRef(initial.current_slide_index);

  const apply = useCallback((next: SessionState) => {
    if (next.version >= versionRef.current) {
      versionRef.current = next.version;
      indexRef.current = next.current_slide_index;
      setSession(next);
    }
  }, []);

  const send = useCallback(
    async (cmd: Command) => {
      setBusy(true);
      setError(null);
      try {
        const body = cmd.action === "next" || cmd.action === "prev" ? { ...cmd, from: indexRef.current } : cmd;
        const res = await fetch("/api/session/command", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "요청 실패");
        const next = (await res.json()) as SessionState;
        apply(next);
        // 공동 진행자에게 누가 무엇을 했는지 알린다 (상태 자체는 DB 구독으로 동기화)
        coRef.current?.send({ type: "broadcast", event: "acted", payload: { who: me, action: cmd.action, index: next.current_slide_index, status: next.status } });
      } catch (e) {
        setError(e instanceof Error ? e.message : "요청 실패");
      } finally {
        setBusy(false);
      }
    },
    [apply, me],
  );

  // 접속자 수(Presence, 관찰만) + 상태 변경 구독 + 공동 진행자 동기화
  useEffect(() => {
    const supabase = createClient();
    const presence = supabase.channel("viewers");
    presence.on("presence", { event: "sync" }, () => setViewers(Object.keys(presence.presenceState()).length)).subscribe();

    // 구독 직후/재연결 시 누락된 변경을 스냅샷으로 보정
    const snapshot = async () => {
      const { data } = await supabase.from("sessions").select("id, recap_id, status, current_slide_index, current_step, version").eq("id", initial.id).maybeSingle();
      if (data) apply(data as SessionState);
    };
    const sync = supabase
      .channel("admin-sessions")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "sessions", filter: `id=eq.${initial.id}` }, (p) => apply(p.new as SessionState))
      .subscribe((status) => {
        setLive(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") void snapshot();
      });

    // 모바일에서 화면이 잠기거나 백그라운드였다 돌아오면 소켓이 조용히 죽어 있을 수 있으므로 복귀 시 스냅샷을 다시 받는다
    const onWake = () => {
      if (document.visibilityState === "visible") void snapshot();
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("online", onWake);
    window.addEventListener("pageshow", onWake);

    // 어드민끼리의 Presence + 누가 조작했는지 알림
    const key = `${me}-${crypto.randomUUID().slice(0, 6)}`;
    const co = supabase.channel("admins", { config: { presence: { key }, broadcast: { self: false } } });
    coRef.current = co;
    let timer: ReturnType<typeof setTimeout>;
    co.on("presence", { event: "sync" }, () => setPeers(Object.keys(co.presenceState()).filter((k) => k !== key).map((k) => k.replace(/-[0-9a-f]{6}$/, ""))))
      .on("broadcast", { event: "acted" }, ({ payload }) => {
        const p = payload as { who: string; action: string; index: number; status: SessionStatus };
        const what = p.action === "status" ? STATUS_LABEL[p.status] : `${p.index + 1}번 슬라이드`;
        setNotice(`${p.who}: ${what}`);
        clearTimeout(timer);
        timer = setTimeout(() => setNotice(null), 3000);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") await co.track({ at: Date.now() });
      });

    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("online", onWake);
      window.removeEventListener("pageshow", onWake);
      coRef.current = null;
      supabase.removeChannel(presence);
      supabase.removeChannel(sync);
      supabase.removeChannel(co);
    };
  }, [initial.id, apply, me]);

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
        <span className="text-zinc-400">
          {!live && <span className="text-amber-400">재연결 중… · </span>}
          접속 {viewers}명 · {STATUS_LABEL[session.status]}
        </span>
      </header>

      <p data-testid="co-admins" className="-mt-2 text-xs text-zinc-500">
        {peers.length ? `함께 진행 중: ${peers.join(", ")}` : "혼자 접속 중"}
        {notice && <span data-testid="co-notice" className="ml-2 text-emerald-400">{notice}</span>}
      </p>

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
