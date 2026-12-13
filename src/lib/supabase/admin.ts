import "server-only";
import { createClient } from "@supabase/supabase-js";

/** RLS를 우회하는 service role 클라이언트. 서버 전용, 어드민 인증 확인 후에만 사용. */
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
