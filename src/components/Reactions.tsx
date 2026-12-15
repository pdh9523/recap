"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

// 무료 Realtime 한도(초당 100건) 때문에 탭을 그대로 브로드캐스트하지 않는다.
// 탭 → 1초마다 합계를 RPC로 서버에 쌓기 → 서버가 1초마다 합계를 한 번만 브로드캐스트 → 각자 폰에서 합계만큼 "연출".
// 내 탭은 즉시 로컬에서 띄우고(눈속임), 서버 합계가 돌아오면 내가 보낸 만큼은 빼고 남의 반응만 추가로 띄운다.
const KINDS = [
  { id: "heart", emoji: "❤️" },
  { id: "clap", emoji: "👏" },
  { id: "laugh", emoji: "😂" },
  { id: "fire", emoji: "🔥" },
  { id: "wow", emoji: "😮" },
  { id: "beef", emoji: "🍖" },
  { id: "wine", emoji: "🍷" },
] as const;
type Kind = (typeof KINDS)[number]["id"];

const MAX_PARTICLES = 24; // 화면에 동시에 떠 있는 이모지 상한
const MAX_PER_TICK = 8; // 합계 1건에서 종류별로 띄울 최대 개수
const FLUSH_MS = 1000;
const LIFE_MS = 2400;

type Particle = { id: number; emoji: string; x: number; delay: number };
const emojiOf = (k: string) => KINDS.find((x) => x.id === k)?.emoji;

export function Reactions({ enabled }: { enabled: boolean }) {
  const [particles, setParticles] = useState<Particle[]>([]);
  const [selected, setSelected] = useState<Kind>("heart");
  const [picking, setPicking] = useState(false);
  const holdRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pending = useRef<Partial<Record<Kind, number>>>({}); // 아직 서버로 안 보낸 내 탭
  const mine = useRef<Partial<Record<Kind, number>>>({}); // 보냈지만 합계에 아직 안 돌아온 내 탭
  const seq = useRef(0);

  const spawn = useCallback((emoji: string, delay: number) => {
    const p: Particle = { id: ++seq.current, emoji, x: 10 + Math.random() * 80, delay };
    setParticles((cur) => [...cur.slice(-(MAX_PARTICLES - 1)), p]);
    // animationend는 reduced-motion에서 오지 않으므로 타이머로 정리한다
    setTimeout(() => setParticles((cur) => cur.filter((q) => q.id !== p.id)), LIFE_MS + delay + 200);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const supabase = createClient();

    const channel = supabase
      .channel("reactions")
      .on("broadcast", { event: "tick" }, ({ payload }) => {
        const counts = (payload as { counts?: Record<string, number> }).counts ?? {};
        for (const [kind, n] of Object.entries(counts)) {
          const emoji = emojiOf(kind);
          if (!emoji) continue;
          const own = mine.current[kind as Kind] ?? 0;
          mine.current[kind as Kind] = Math.max(own - n, 0);
          const others = Math.min(Math.max(n - own, 0), MAX_PER_TICK);
          for (let i = 0; i < others; i++) spawn(emoji, Math.random() * 900);
        }
      })
      .subscribe();

    const timer = setInterval(() => {
      // 종류가 여러 개여도 한 번의 요청으로 보낸다(시청자당 초당 최대 1회)
      const batch: Partial<Record<Kind, number>> = {};
      for (const k of KINDS) {
        const n = pending.current[k.id] ?? 0;
        if (!n) continue;
        pending.current[k.id] = 0;
        batch[k.id] = n;
        mine.current[k.id] = (mine.current[k.id] ?? 0) + n;
      }
      if (!Object.keys(batch).length) return;
      void supabase.rpc("add_reactions", { p_counts: batch }).then(({ error }) => {
        if (!error) return;
        for (const [k, n] of Object.entries(batch)) mine.current[k as Kind] = Math.max((mine.current[k as Kind] ?? 0) - n, 0);
      });
    }, FLUSH_MS);

    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [enabled, spawn]);

  const tap = useCallback(
    (kind: Kind) => {
      spawn(emojiOf(kind)!, 0);
      pending.current[kind] = Math.min((pending.current[kind] ?? 0) + 1, 30);
    },
    [spawn],
  );

  // 꾹 누르면 연속으로 보낸다(전송은 어차피 1초 배치)
  const stopHold = useCallback(() => {
    if (holdRef.current) clearInterval(holdRef.current);
    holdRef.current = null;
  }, []);
  const startHold = () => {
    tap(selected);
    stopHold();
    holdRef.current = setInterval(() => tap(selected), 160);
  };
  useEffect(() => stopHold, [stopHold]);

  if (!enabled) return null;
  const current = emojiOf(selected)!;
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 bottom-20 h-64 overflow-hidden" aria-hidden>
        {particles.map((p) => (
          <span key={p.id} className="absolute bottom-0 text-3xl opacity-0" style={{ left: `${p.x}%`, animation: `float-up ${LIFE_MS}ms ease-out ${p.delay}ms forwards` }}>
            {p.emoji}
          </span>
        ))}
      </div>
      <div className="relative flex items-center justify-center gap-3 px-4 pb-1">
        {picking && (
          <div role="listbox" aria-label="반응 이모지 선택" className="absolute bottom-full mb-2 flex gap-1 rounded-full bg-black/55 p-1.5 backdrop-blur-sm">
            {KINDS.map((k) => (
              <button
                key={k.id}
                role="option"
                aria-selected={k.id === selected}
                onClick={() => {
                  setSelected(k.id);
                  setPicking(false);
                }}
                className={`h-10 w-10 rounded-full text-2xl ${k.id === selected ? "bg-white/25" : "active:bg-white/15"}`}
              >
                {k.emoji}
              </button>
            ))}
          </div>
        )}
        <button
          onClick={() => setPicking((v) => !v)}
          aria-label="이모지 바꾸기"
          aria-expanded={picking}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-black/20 text-sm active:bg-black/35"
        >
          {picking ? "✕" : "⌃"}
        </button>
        <button
          onPointerDown={(e) => {
            e.preventDefault();
            setPicking(false);
            startHold();
          }}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onContextMenu={(e) => e.preventDefault()}
          aria-label={`${selected} 반응 보내기`}
          className="h-14 w-14 touch-manipulation select-none rounded-full bg-black/25 text-3xl ring-1 ring-white/15 active:scale-90 active:bg-black/40"
        >
          {current}
        </button>
        <span className="w-9" aria-hidden />
      </div>
    </>
  );
}
