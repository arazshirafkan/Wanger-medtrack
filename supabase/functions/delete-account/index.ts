import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "https://arazshirafkan.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });

  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token || token === authorization) {
    return Response.json({ error: "Authentication required" }, { status: 401, headers: corsHeaders });
  }

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: userResult, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userResult.user) {
    return Response.json({ error: "Invalid session" }, { status: 401, headers: corsHeaders });
  }

  const lastSignIn = userResult.user.last_sign_in_at ? Date.parse(userResult.user.last_sign_in_at) : 0;
  if (!lastSignIn || Date.now() - lastSignIn > 5 * 60_000) {
    return Response.json({ error: "Please sign in again before deleting your account." }, { status: 403, headers: corsHeaders });
  }

  const admin = createClient(url, serviceRole, { auth: { persistSession: false, autoRefreshToken: false } });
  const userId = userResult.user.id;

  let offset = 0;
  const paths: string[] = [];
  while (true) {
    const listed = await admin.storage.from("medical-documents").list(userId, { limit: 500, offset });
    if (listed.error) {
      return Response.json({ error: "Could not enumerate private documents; account was not deleted." }, { status: 500, headers: corsHeaders });
    }
    paths.push(...(listed.data ?? [])
      .filter((entry) => entry.id)
      .map((entry) => `${userId}/${entry.name}`));
    if ((listed.data ?? []).length < 500) break;
    offset += 500;
  }

  for (let index = 0; index < paths.length; index += 100) {
    const removed = await admin.storage.from("medical-documents").remove(paths.slice(index, index + 100));
    if (removed.error) {
      return Response.json({ error: "Could not remove private documents; account was not deleted." }, { status: 500, headers: corsHeaders });
    }
  }

  const deleted = await admin.auth.admin.deleteUser(userId);
  if (deleted.error) {
    return Response.json({ error: "Account deletion failed after document cleanup. Contact support." }, { status: 500, headers: corsHeaders });
  }

  return Response.json({ deleted: true }, { headers: corsHeaders });
});
