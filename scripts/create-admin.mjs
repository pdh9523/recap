// 사용법: node --env-file=.env.local scripts/create-admin.mjs <email> <password>
import { createClient } from "@supabase/supabase-js";

const [email, password] = process.argv.slice(2);
if (!email || !password) {
  console.error("usage: create-admin.mjs <email> <password>");
  process.exit(1);
}

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
if (error) throw error;
const { error: e2 } = await db.from("admins").insert({ user_id: data.user.id });
if (e2) throw e2;
console.log("admin created:", data.user.id);
