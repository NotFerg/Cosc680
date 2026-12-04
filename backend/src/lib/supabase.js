import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL_STAGING, SUPABASE_PUBLISHABLE_KEY_STAGING, VERCEL } = process.env;
const useLegacyLocalConfig = !VERCEL && !SUPABASE_URL && !SUPABASE_PUBLISHABLE_KEY;
const url = useLegacyLocalConfig ? SUPABASE_URL_STAGING : SUPABASE_URL;
const key = useLegacyLocalConfig ? SUPABASE_PUBLISHABLE_KEY_STAGING : SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) throw new Error("Configure a matching Supabase URL and publishable key.");

const supabase = createClient(url, key);
export default supabase;
export function createUserClient(accessToken) {
  return createClient(url, key, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
