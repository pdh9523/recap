// 로컬 스모크 테스트: node --env-file=.env.local scripts/smoke.mjs <email> <password>
// 전제: `supabase start`, `pnpm dev`(3000), 어드민 계정 생성 완료
import { createClient } from "@supabase/supabase-js";

const [email, password] = process.argv.slice(2);
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;

// 이 스크립트는 모든 세션을 삭제한다. 로컬 Supabase 외에는 절대 실행하지 않는다.
const host = new globalThis.URL(URL_ ?? "http://invalid").hostname;
if (!["127.0.0.1", "localhost"].includes(host)) {
  console.error(`중단: 로컬이 아닌 Supabase(${host})를 대상으로는 실행하지 않습니다.`);
  process.exit(1);
}
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const APP = process.env.APP_URL ?? "http://localhost:3000";
const ok = (c, m) => { if (!c) { console.error("FAIL:", m); process.exitCode = 1; } else console.log("ok  :", m); };

const admin = createClient(URL_, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const user = createClient(URL_, KEY, { auth: { persistSession: false } });
const { data: login, error: le } = await user.auth.signInWithPassword({ email, password });
if (le) throw le;

// @supabase/ssr 쿠키 형식
const ref = new globalThis.URL(URL_).hostname.split(".")[0];
const cookie = `sb-${ref}-auth-token=base64-${Buffer.from(JSON.stringify(login.session)).toString("base64url")}`;
const post = (body, withCookie = true) =>
  fetch(`${APP}/api/session/command`, { method: "POST", headers: { "content-type": "application/json", ...(withCookie ? { cookie } : {}) }, body: JSON.stringify(body) });

// 정리 + 데이터 준비 (어드민 RLS로 생성)
await admin.from("sessions").delete().neq("id", "00000000-0000-0000-0000-000000000000");
const { data: recap } = await user.from("recaps").insert({ title: "smoke" }).select("id").single();
ok(!!recap, "admin can create recap via RLS");
await user.from("slides").insert([0, 1, 2].map((i) => ({ recap_id: recap.id, position: i, type: "title", content: { type: "title", title: `SLIDE-${i}` }, notes: `SECRET-NOTE-${i}` })));
const { data: sess, error: se } = await admin.from("sessions").insert({ recap_id: recap.id }).select().single();
if (se) throw se;

// 두 번째 활성 세션은 거부
const dup = await admin.from("sessions").insert({ recap_id: recap.id });
ok(dup.error?.code === "23505", "second active session rejected");

// viewer(anon) 구독
const anon = createClient(URL_, KEY, { auth: { persistSession: false } });
const events = [];
await new Promise((res) => anon.channel("t").on("postgres_changes", { event: "UPDATE", schema: "public", table: "sessions" }, (p) => events.push(p.new)).subscribe((s) => s === "SUBSCRIBED" && res()));

await new Promise((r) => setTimeout(r, 1000)); // SUBSCRIBED 직후 변경 스트림이 준비될 때까지 대기
ok((await post({ action: "next" }, false)).status === 401, "unauthenticated command rejected (401)");
ok((await post({ action: "bogus" })).status === 400, "invalid command rejected (400)");
ok((await post({ action: "status", status: "live" })).ok, "status -> live");
const r = await post({ action: "next" });
ok(r.ok && (await r.json()).current_slide_index === 1, "next -> index 1");
await post({ action: "goto", slideIndex: 99 });
await post({ action: "prev" });
await new Promise((r) => setTimeout(r, 1500));
const versions = events.map((e) => e.version);
ok(events.length >= 4, `viewer received ${events.length} realtime events`);
ok(versions.every((v, i) => i === 0 || v > versions[i - 1]), `versions strictly increasing: ${versions}`);
ok(events.at(-1).current_slide_index === 1, "goto 99 clamped to last (2), prev -> 1");

// anon은 쓰기 불가
const w = await anon.from("sessions").update({ current_slide_index: 2 }).eq("id", sess.id).select();
ok((w.data ?? []).length === 0, "anon cannot update sessions");

// 진행 대본(notes)은 anon에게 노출되면 안 된다
const leak = await anon.from("slides").select("notes");
ok(!!leak.error, "anon cannot select slides.notes (column privilege)");
const star = await anon.from("slides").select("*");
ok(!!star.error || (star.data ?? []).every((r) => !("notes" in r)), "anon select * does not expose notes");
const okCols = await anon.from("slides").select("id, position, content");
ok((okCols.data ?? []).length === 3, "anon can still read non-secret slide columns");
const adminNotes = await user.from("slides").select("notes").eq("recap_id", recap.id);
ok((adminNotes.data ?? []).some((r) => r.notes.startsWith("SECRET-NOTE")), "admin can read notes");

// viewer 페이지(SSR)에 현재 슬라이드가 렌더되는지
const html = await (await fetch(APP + "/")).text();
ok(html.includes("SLIDE-1"), "viewer page renders current slide");
ok(!html.includes("SECRET-NOTE"), "viewer page HTML does not contain notes");

await post({ action: "status", status: "ended" });
await admin.from("sessions").delete().eq("id", sess.id);
await user.from("recaps").delete().eq("id", recap.id);
await anon.removeAllChannels();
process.exit(process.exitCode ?? 0);
