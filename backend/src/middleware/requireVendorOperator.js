import supabase, { createUserClient } from "../lib/supabase.js";
import { createRequireAuth } from "./requireAuth.js";

async function managesVendor(client, userId, vendorId) {
  const { data: profile, error: profileError } = await client.from("profiles")
    .select("id")
    .eq("auth_user_id", userId)
    .eq("role", "operator")
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile?.id) return false;

  const { data: membership, error } = await client.from("vendor_staff")
    .select("vendor_id")
    .eq("profile_id", profile.id)
    .eq("vendor_id", vendorId)
    .maybeSingle();
  if (error) throw error;
  return membership?.vendor_id === vendorId;
}

async function requireMembership(req, res, next) {
  res.set("Cache-Control", "private, no-store");
  const { vendorId } = req.params;
  const id = Number(vendorId);
  if (!/^\d+$/.test(vendorId) || id < 1 || id > 2147483647) {
    return res.status(400).json({ message: "Invalid vendor ID" });
  }

  const token = req.headers.authorization.split(/ +/)[1];
  const client = createUserClient(token);
  try {
    if (!await managesVendor(client, req.auth.userId, id)) {
      return res.status(403).json({ message: "Staff access to this vendor is required" });
    }
  } catch {
    return res.status(503).json({ message: "Could not verify vendor access" });
  }
  // Downstream queries must scope the record to this verified vendor, including writes by order ID.
  req.vendorAccess = { client, vendorId: id };
  return next();
}

export const requireVendorOperator = [createRequireAuth(supabase), requireMembership];
