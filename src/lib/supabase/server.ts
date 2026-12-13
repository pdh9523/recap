import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** 로그인한 사용자 권한(RLS 적용)으로 동작하는 서버 클라이언트 */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Server Component에서 호출된 경우 무시 (proxy가 세션 갱신 담당)
          }
        },
      },
    },
  );
}
