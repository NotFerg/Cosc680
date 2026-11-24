
import { supabase } from "../lib/supabaseClient";

export async function loginWithEmail(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data?.user || !data?.session) {
    throw new Error("Authentication failed");
  }

  return data.user;
}
