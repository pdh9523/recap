"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import type { SessionState } from "@/lib/schemas/session";
import type { Slide } from "@/lib/schemas/slide";
import { SlideView, imageUrl } from "@/components/slides/SlideView";

const COLUMNS = "id, recap_id, status, current_slide_index, current_step, version";

type Conn = "connecting" | "connected" | "reconnecting";

export function Viewer({ initialSession, slides }: { initialSession: SessionState | null; slides: Slide[] }) {
  const router = useRouter();
  const [session, setSession] = useState(initialSession);
  const [conn, setConn] = useState<Conn>("connecting");
  const [count, setCount] = useState(0);
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    const supabase = createClient();

    // 같은 세션이면 version이 더 큰 상태만 적용, 다른 세션이면 서버 데이터를 다시 받는다
    const apply = (next: SessionState) => {
      const cur = sessionRef.current;
      if (!cur || cur.id !== next.id) {
        if (next.status !== "ended") router.refresh();
        else if (cur) setSession(next);
        return;
      }
      if (next.version > cur.version) setSession(next);
    };

    const sync = supabase
      .channel("viewer-sessions")
      .on("postgres_changes", { event: "*", schema: "public", table: "sessions" }, (payload) => {
        if (payload.eventType !== "DELETE") apply(payload.new as SessionState);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          setConn("connected");
          // 구독 직후 누락 보정: 스냅샷 조회
          const { data } = await supabase
            .from("sessions")
            .select(COLUMNS)
            .neq("status", "ended")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (data) apply(data as SessionState);
          else if (sessionRef.current) router.refresh();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConn("reconnecting");
        }
      });

    const presence = supabase.channel("viewers", { config: { presence: { key: crypto.randomUUID() } } });
    presence
      .on("presence", { event: "sync" }, () => setCount(Object.keys(presence.presenceState()).length))
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") await presence.track({ at: Date.now() });
      });

    return () => {
      supabase.removeChannel(sync);
      supabase.removeChannel(presence);
    };
  }, [router]);

  // 다음 슬라이드 이미지 미리 불러오기
  const index = session?.current_slide_index ?? 0;
  useEffect(() => {
    const next = slides[index + 1];
    if (next?.content.type === "image") new Image().src = imageUrl(next.content.path);
  }, [index, slides]);

  if (!session || session.status === "waiting") return <Message text="곧 시작합니다" conn={conn} />;
  if (session.status === "ended") return <Message text="리캡이 끝났습니다" conn={conn} />;

  const slide = slides[Math.min(index, slides.length - 1)];
  const progress = slides.length ? ((index + 1) / slides.length) * 100 : 0;

  return (
    <main className="relative flex flex-1 flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="h-1 w-full bg-zinc-800">
        <div className="h-full bg-white transition-[width] duration-500" style={{ width: `${progress}%` }} />
      </div>
      <div key={slide?.id} className="min-h-0 flex-1 animate-[fade_300ms_ease-out]">
        {slide && <SlideView content={slide.content} />}
      </div>
      {session.status === "paused" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-lg backdrop-blur-sm">잠시 멈춤</div>
      )}
      <footer className="flex items-center justify-between px-4 py-3 text-xs text-zinc-500">
        <span>{conn === "connected" ? `접속 ${count}명` : "연결 중…"}</span>
        <span className="tabular-nums">
          {index + 1} / {slides.length}
        </span>
      </footer>
    </main>
  );
}

function Message({ text, conn }: { text: string; conn: Conn }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-zinc-400">
      <p className="text-lg">{text}</p>
      {conn !== "connected" && <p className="text-xs text-zinc-600">연결 중…</p>}
    </main>
  );
}
