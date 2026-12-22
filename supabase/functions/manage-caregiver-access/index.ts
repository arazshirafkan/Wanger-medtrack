import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "https://arazshirafkan.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const allowedScopes = new Set(["medications", "dose_history", "appointments", "measurements"]);

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });

  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token || token === authorization) return Response.json({ error: "Authentication required" }, { status: 401, headers: corsHeaders });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return Response.json({ error: "Invalid session" }, { status: 401, headers: corsHeaders });

  const admin = createClient(url, serviceRole, { auth: { persistSession: false, autoRefreshToken: false } });
  let body: { action?: string; email?: string; scopes?: string[]; expiresAt?: string | null; grantId?: string };
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400, headers: corsHeaders }); }

  if (body.action === "revoke") {
    if (!body.grantId) return Response.json({ error: "grantId is required" }, { status: 400, headers: corsHeaders });
    const { data, error } = await admin.from("access_grants")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", body.grantId)
      .eq("owner_user_id", authData.user.id)
      .is("revoked_at", null)
      .select("id")
      .maybeSingle();
    if (error) return Response.json({ error: "Could not revoke access" }, { status: 500, headers: corsHeaders });
    if (!data) return Response.json({ error: "Active grant not found" }, { status: 404, headers: corsHeaders });
    await admin.from("security_audit_events").insert({
      user_id: authData.user.id,
      event_type: "caregiver_access_revoked",
      resource_type: "access_grant",
      resource_id: data.id,
    });
    return Response.json({ revoked: true }, { headers: corsHeaders });
  }

  if (body.action !== "grant") return Response.json({ error: "Unsupported action" }, { status: 400, headers: corsHeaders });
  const email = (body.email ?? "").trim().toLowerCase();
  const scopes = [...new Set(body.scopes ?? [])];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: "Enter a valid email address" }, { status: 400, headers: corsHeaders });
  if (scopes.length === 0 || scopes.some((scope) => !allowedScopes.has(scope))) return Response.json({ error: "Choose at least one supported access scope" }, { status: 400, headers: corsHeaders });

  if (!body.expiresAt) return Response.json({ error: "An expiry date is required for caregiver access" }, { status: 400, headers: corsHeaders });
  let expiresAt: string | null = null;
  if (body.expiresAt) {
    const parsed = Date.parse(body.expiresAt);
    if (!Number.isFinite(parsed) || parsed <= Date.now() || parsed > Date.now() + 366 * 24 * 60 * 60_000) {
      return Response.json({ error: "Expiry must be within the next 366 days" }, { status: 400, headers: corsHeaders });
    }
    expiresAt = new Date(parsed).toISOString();
  }

  let grantee = null;
  for (let page = 1; page <= 20; page++) {
    const result = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (result.error) return Response.json({ error: "Could not verify the caregiver account" }, { status: 500, headers: corsHeaders });
    grantee = result.data.users.find((candidate) =>
      candidate.email?.toLowerCase() === email && Boolean(candidate.email_confirmed_at),
    ) ?? null;
    if (grantee || result.data.users.length < 1000) break;
  }

  if (!grantee) return Response.json({ error: "A registered account with this verified email was not found. The caregiver must sign in and verify their email first." }, { status: 404, headers: corsHeaders });
  if (grantee.id === authData.user.id) return Response.json({ error: "You cannot share access with your own account" }, { status: 400, headers: corsHeaders });

  const existing = await admin.from("access_grants").select("id")
    .eq("owner_user_id", authData.user.id)
    .eq("grantee_user_id", grantee.id)
    .is("revoked_at", null)
    .maybeSingle();
  if (existing.error) return Response.json({ error: "Could not check existing access" }, { status: 500, headers: corsHeaders });

  const saved = existing.data
    ? await admin.from("access_grants").update({
        scopes,
        expires_at: expiresAt,
        grantee_email: email,
      }).eq("id", existing.data.id).select("id").single()
    : await admin.from("access_grants").insert({
        owner_user_id: authData.user.id,
        grantee_user_id: grantee.id,
        grantee_email: email,
        scopes,
        expires_at: expiresAt,
      }).select("id").single();

  if (saved.error) return Response.json({ error: "Could not create access grant" }, { status: 500, headers: corsHeaders });
  await admin.from("security_audit_events").insert({
    user_id: authData.user.id,
    event_type: "caregiver_access_granted",
    resource_type: "access_grant",
    resource_id: saved.data.id,
  });
  return Response.json({ grantId: saved.data.id }, { headers: corsHeaders });
});
