// 반응 부하 테스트(로컬 전용): node --env-file=.env.local scripts/load-reactions.mjs [clients=30] [tapsPerSec=10] [seconds=10]
// 전제: `supabase start` + 마이그레이션 적용. 모든 세션을 지운다.
import { createClient } from "@supabase/supabase-js";

const [clients = 30, tps = 10, secs = 10] = process.argv.slice(2).map(Number);
const U = process.env.NEXT_PUBLIC_SUPABASE_URL;
const host = new globalThis.URL(U ?? "http://invalid").hostname;
if (!["127.0.0.1", "localhost"].includes(host)) { console.error("로컬이 아닌 Supabase에서는 실행하지 않습니다."); process.exit(1); }
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const ok = (c, m) => { console.log(c ? "ok  :" : "FAIL:", m); if (!c) process.exitCode = 1; };

const admin = createClient(U, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
await admin.from("sessions").delete().neq("id", "00000000-0000-0000-0000-000000000000");
const { data: recap } = await admin.from("recaps").insert({ title: "load" }).select("id").single();
await admin.from("slides").insert({ recap_id: recap.id, position: 0, type: "title", content: { type: "title", title: "x" } });

// 상영 중이 아니면 집계하지 않는다
const probe = createClient(U, KEY, { auth: { persistSession: false } });
await admin.from("sessions").insert({ recap_id: recap.id }); // waiting
await probe.rpc("add_reactions", { p_counts: { heart: 5 } });
const { data: t0 } = await admin.from("reaction_tally").select("n").eq("kind", "heart").single();
ok(t0.n === 0, "waiting 세션에서는 집계하지 않음");
await admin.from("sessions").update({ status: "live" }).eq("recap_id", recap.id);
const bad = await probe.rpc("add_reactions", { p_counts: { bogus: 5, heart: "x", fire: -3 } });
ok(!bad.error, "허용되지 않은 종류는 조용히 무시");
await probe.rpc("add_reactions", { p_counts: { heart: 999999 } });
await new Promise((r) => setTimeout(r, 1500));

const stats = [];
const subs = [];
for (let i = 0; i < clients; i++) {
  const c = createClient(U, KEY, { auth: { persistSession: false } });
  const s = { ticks: 0, total: 0, max: 0, ok: false };
  stats.push(s);
  await new Promise((res) => c.channel("reactions").on("broadcast", { event: "tick" }, ({ payload }) => {
    s.ticks++;
    const n = Object.values(payload.counts).reduce((a, b) => a + b, 0);
    s.total += n; s.max = Math.max(s.max, n);
  }).subscribe((st) => { if (st === "SUBSCRIBED") { s.ok = true; res(); } }));
  subs.push(c);
}
ok(stats.every((s) => s.ok), `${clients}개 클라이언트 구독 완료`);

const started = Date.now();
let sent = 0;
await Promise.all(subs.map(async (c, i) => {
  const kinds = ["heart", "clap", "laugh", "fire", "wow", "beef", "wine"];
  for (let t = 0; t < secs * tps; t++) {
    await c.rpc("add_reactions", { p_counts: { [kinds[(i + t) % 7]]: 1 } });
    sent++;
    await new Promise((r) => setTimeout(r, 1000 / tps));
  }
}));
await new Promise((r) => setTimeout(r, 2500));
const elapsed = (Date.now() - started) / 1000;

const ticks = stats.map((s) => s.ticks);
const per = Math.max(...ticks) / elapsed;
console.log(`전송 ${sent}건(${(sent / (elapsed - 2.5)).toFixed(0)}건/초) · 경과 ${elapsed.toFixed(1)}s · 클라이언트당 tick ${Math.min(...ticks)}~${Math.max(...ticks)}개 (${per.toFixed(2)}/초)`);
console.log(`브로드캐스트 전달 합계 ≈ ${(ticks.reduce((a, b) => a + b, 0) / elapsed).toFixed(0)}건/초 (무료 한도 100)`);
console.log(`tick당 최대 합계 ${Math.max(...stats.map((s) => s.max))}`);
ok(per <= 1.3, "브로드캐스트는 초당 ~1건으로 고정");
ok(Math.min(...ticks) >= secs - 2, "모든 클라이언트가 연결을 유지하며 tick을 받음");
ok(Math.max(...stats.map((s) => s.max)) <= 200 * 7, "tick 합계에 상한 적용");

for (const c of subs) await c.removeAllChannels();
await admin.from("sessions").delete().eq("recap_id", recap.id);
await admin.from("recaps").delete().eq("id", recap.id);
process.exit(process.exitCode ?? 0);
