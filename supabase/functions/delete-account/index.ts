/* global Deno */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const appOrigin = Deno.env.get("APP_ORIGIN") ?? "";
const bucketName = "medical-documents";

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function reply(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      "access-control-allow-origin": appOrigin,
      "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
      "access-control-allow-methods": "POST, OPTIONS",
      "vary": "Origin",
    },
  });
}

function tokenClaims(token: string): Record<string, unknown> {
  const part = token.split(".")[1];
  if (!part) return {};
  const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  try {
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function listAllFiles(prefix: string, depth = 0): Promise<string[]> {
  if (depth > 5) throw new Error("Storage folder nesting limit exceeded");
  const paths: string[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await admin.storage.from(bucketName).list(prefix, {
      limit: 1000,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw new Error("Could not enumerate private documents");

    for (const item of data ?? []) {
      const path = prefix + "/" + item.name;
      if (item.id === null) {
        paths.push(...await listAllFiles(path, depth + 1));
      } else {
        paths.push(path);
      }
    }

    if (!data || data.length < 1000) break;
    offset += data.length;
  }

  return paths;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return reply({ ok: true }, 200);
  if (request.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  if (!appOrigin || request.headers.get("origin") !== appOrigin) return reply({ error: "Origin not allowed" }, 403);
  if (!supabaseUrl || !anonKey || !serviceRoleKey) return reply({ error: "Service is not configured" }, 503);

  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return reply({ error: "Authentication required" }, 401);

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user?.email) return reply({ error: "Invalid session" }, 401);

  const claims = tokenClaims(token);
  const authTime = Number(claims.auth_time ?? 0);
  if (!authTime || Date.now() / 1000 - authTime > 15 * 60) {
    return reply({ error: "Please sign in again before deleting your account" }, 403);
  }

  let body: { confirmEmail?: string; confirmation?: string };
  try {
    body = await request.json();
  } catch {
    return reply({ error: "Invalid JSON" }, 400);
  }

  if (body.confirmation !== "DELETE" || body.confirmEmail?.trim().toLowerCase() !== authData.user.email.toLowerCase()) {
    return reply({ error: "Confirmation did not match" }, 400);
  }

  try {
    const paths = await listAllFiles(authData.user.id);
    for (let index = 0; index < paths.length; index += 100) {
      const { error } = await admin.storage.from(bucketName).remove(paths.slice(index, index + 100));
      if (error) throw new Error("Could not remove all private document files");
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(authData.user.id);
    if (deleteError) throw new Error("Account deletion failed");

    return reply({ deleted: true }, 200);
  } catch {
    return reply({ error: "Account deletion could not be completed. Contact support before retrying." }, 500);
  }
});
