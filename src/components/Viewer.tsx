"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import type { SessionState } from "@/lib/schemas/session";
import type { Slide } from "@/lib/schemas/slide";
import { SlideView, imageUrl } from "@/components/slides/SlideView";
import { SlideStage } from "@/components/slides/SlideStage";
import { ACCENT, INK_MUTED, slideColor } from "@/lib/theme";
import { Reactions } from "@/components/Reactions";
import { reportWarning, trackEvent } from "@/lib/telemetry";

const COLUMNS = "id, recap_id, status, current_slide_index, current_step, version";

// 반응 기능 스위치: 프로덕션에서는 pg_cron 작업(flush-reactions)을 등록한 뒤 NEXT_PUBLIC_REACTIONS_ENABLED=1 로 켠다
const REACTIONS_ON = process.env.NEXT_PUBLIC_REACTIONS_ENABLED === "1";

type Conn = "connecting" | "connected" | "reconnecting";

export function Viewer({ initialSession, slides, title }: { initialSession: SessionState | null; slides: Slide[]; title: string }) {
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
          trackEvent("realtime_connected");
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
          reportWarning("realtime_disconnected", { status });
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

  const live = !!session && (session.status === "live" || session.status === "paused");
  const color = slideColor(live ? index : 1);

  // 배경색이 안전영역/데스크톱 여백까지 이어지도록 body 색도 함께 전환
  useEffect(() => {
    document.body.style.transition = "background-color 500ms";
    document.body.style.backgroundColor = color;
  }, [color]);

  if (!session || session.status === "waiting") return <Message stage={1} eyebrow={title} text="곧 시작합니다" conn={conn} />;
  if (session.status === "ended") return <Message stage={0} eyebrow={title} text="리캡이 끝났습니다" sub="함께해 주셔서 감사합니다" conn={conn} />;

  const slide = slides[Math.min(index, slides.length - 1)];

  return (
    <SlideStage index={index} className="relative flex flex-1 flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="flex gap-1 px-4 pt-3" aria-hidden>
        {slides.map((s, i) => (
          <span key={s.id} className="h-[3px] flex-1 rounded-full transition-colors duration-500" style={{ backgroundColor: i <= index ? ACCENT : "rgba(245,239,230,0.22)" }} />
        ))}
      </div>
      <div key={slide?.id} className="flex min-h-0 flex-1 flex-col animate-[fade_450ms_ease-out]">
        {slide && <SlideView content={slide.content} />}
      </div>
      {session.status === "paused" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-lg font-medium backdrop-blur-sm">잠시 멈춤</div>
      )}
      <Reactions enabled={REACTIONS_ON && session.status === "live"} />
      <footer className="flex items-center justify-between px-5 py-3 text-xs" style={{ color: INK_MUTED, opacity: 0.6 }}>
        <span>{conn === "connected" ? `접속 ${count}명` : "연결 중…"}</span>
        <span className="tabular-nums">
          {index + 1} / {slides.length}
        </span>
      </footer>
    </SlideStage>
  );
}

function Message({ stage, eyebrow, text, sub, conn }: { stage: number; eyebrow?: string; text: string; sub?: string; conn: Conn }) {
  return (
    <SlideStage index={stage} className="flex flex-1 flex-col justify-center gap-4 px-9">
      <span className="h-1 w-12 rounded-full" style={{ backgroundColor: ACCENT }} />
      {eyebrow && (
        <p className="text-base font-medium break-keep" style={{ color: ACCENT }}>
          {eyebrow}
        </p>
      )}
      <p className="text-[2.5rem] font-black leading-tight tracking-tight break-keep">{text}</p>
      {sub && (
        <p className="text-lg break-keep" style={{ color: INK_MUTED }}>
          {sub}
        </p>
      )}
      {conn !== "connected" && (
        <p className="text-xs" style={{ color: INK_MUTED, opacity: 0.6 }}>
          연결 중…
        </p>
      )}
    </SlideStage>
  );
}
