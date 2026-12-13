"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { slideContentSchema, type SlideContent, type SlideType } from "@/lib/schemas/slide";

async function requireAdmin() {
  if (!(await getAdminUser())) throw new Error("unauthorized");
  return createClient();
}

const DEFAULTS: Record<SlideType, SlideContent> = {
  title: { type: "title", title: "새 제목", subtitle: "" },
  text: { type: "text", heading: "", body: "내용을 입력하세요" },
  image: { type: "image", path: "", caption: "" },
  ranking: {
    type: "ranking",
    label: "랭킹 제목",
    total: 1000,
    unit: "개",
    format: "count",
    showBars: true,
    items: [
      { name: "1위 항목", value: 300 },
      { name: "2위 항목", value: 250 },
      { name: "3위 항목", value: 200 },
      { name: "4위 항목", value: 150 },
      { name: "5위 항목", value: 100 },
    ],
  },
  stat: { type: "stat", label: "항목", value: "0", description: "" },
};

export async function createRecap(formData: FormData) {
  const db = await requireAdmin();
  const title = String(formData.get("title") ?? "").trim() || "새 리캡";
  const { data, error } = await db.from("recaps").insert({ title }).select("id").single();
  if (error) throw new Error(error.message);
  redirect(`/admin/recaps/${data.id}`);
}

export async function renameRecap(id: string, title: string) {
  const db = await requireAdmin();
  const { error } = await db.from("recaps").update({ title: title.trim() || "제목 없음", updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

export async function deleteRecap(id: string) {
  const db = await requireAdmin();
  const { error } = await db.from("recaps").delete().eq("id", id);
  if (error) throw new Error(error.code === "23503" ? "상영 기록이 있는 리캡은 삭제할 수 없습니다" : error.message);
  revalidatePath("/admin");
  redirect("/admin");
}

export async function addSlide(recapId: string, type: SlideType) {
  const db = await requireAdmin();
  const { data: last } = await db.from("slides").select("position").eq("recap_id", recapId).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await db.from("slides").insert({ recap_id: recapId, position: (last?.position ?? -1) + 1, type, content: DEFAULTS[type] });
  if (error) throw new Error(error.message);
  revalidatePath(`/admin/recaps/${recapId}`);
}

export async function updateSlide(id: string, recapId: string, content: SlideContent, notes: string) {
  const db = await requireAdmin();
  const parsed = slideContentSchema.parse(content);
  const { error } = await db.from("slides").update({ type: parsed.type, content: parsed, notes: notes.slice(0, 5000) }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/admin/recaps/${recapId}`);
}

export async function deleteSlide(id: string, recapId: string) {
  const db = await requireAdmin();
  const { data: slide } = await db.from("slides").select("content").eq("id", id).maybeSingle();
  const { error } = await db.from("slides").delete().eq("id", id);
  if (error) throw new Error(error.message);

  const content = slide?.content as SlideContent | undefined;
  if (content?.type === "image" && content.path) await db.storage.from("slide-images").remove([content.path]);

  // 순서 재정렬
  const { data: rest } = await db.from("slides").select("id").eq("recap_id", recapId).order("position");
  for (const [i, s] of (rest ?? []).entries()) await db.from("slides").update({ position: i }).eq("id", s.id);
  revalidatePath(`/admin/recaps/${recapId}`);
}

export async function moveSlide(id: string, recapId: string, dir: -1 | 1) {
  const db = await requireAdmin();
  const { data: slides } = await db.from("slides").select("id, position").eq("recap_id", recapId).order("position");
  const list = slides ?? [];
  const i = list.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  // unique(position) 충돌을 피하기 위해 임시 위치를 거친다
  const [a, b] = [list[i], list[j]];
  await db.from("slides").update({ position: -1 }).eq("id", a.id);
  await db.from("slides").update({ position: a.position }).eq("id", b.id);
  await db.from("slides").update({ position: b.position }).eq("id", a.id);
  revalidatePath(`/admin/recaps/${recapId}`);
}

/** 새 세션 시작(대기 상태). 이미 진행 중인 세션이 있으면 실패한다. */
export async function startSession(recapId: string) {
  if (!(await getAdminUser())) throw new Error("unauthorized");
  const db = createAdminClient();
  const { count } = await db.from("slides").select("id", { count: "exact", head: true }).eq("recap_id", recapId);
  if (!count) throw new Error("슬라이드가 없는 리캡은 상영할 수 없습니다");
  const { error } = await db.from("sessions").insert({ recap_id: recapId });
  if (error) throw new Error(error.code === "23505" ? "이미 진행 중인 세션이 있습니다" : error.message);
  redirect("/admin/live");
}
