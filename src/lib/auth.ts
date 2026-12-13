import "server-only";
import { createClient } from "@/lib/supabase/server";

/** 로그인했고 admins 테이블에 있는 사용자만 통과. 아니면 null. */
export async function getAdminUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: row } = await supabase.from("admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  return row ? data.user : null;
}
