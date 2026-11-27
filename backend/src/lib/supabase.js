import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
const supabase = createClient(
  process.env.SUPABASE_URL_STAGING,
  process.env.SUPABASE_PUBLISHABLE_KEY_STAGING,
);
export default supabase;
