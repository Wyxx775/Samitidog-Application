// Supabase Edge Function: Gemini proxy. The Gemini API key stays server-side.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...cors, "content-type": "application/json" } });
  try {
    const key = Deno.env.get("GEMINI_API_KEY");
    if (!key) throw new Error("Secret GEMINI_API_KEY manquant dans Supabase.");
    const body = await req.json();
    if (!Array.isArray(body.contents) || body.contents.length === 0) throw new Error("Conversation vide.");
    const payload: Record<string, unknown> = {
      contents: body.contents,
      generationConfig: { temperature: 0.7, maxOutputTokens: 4096 },
    };
    if (Array.isArray(body.tools) && body.tools.length) payload.tools = body.tools;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35000);
    let upstream: Response;
    try {
      upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("Google Gemini n'a pas répondu dans les 35 secondes.");
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
    const raw = await upstream.text();
    let data: unknown;
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error(`Réponse Google illisible (HTTP ${upstream.status}).`);
    }
    return new Response(JSON.stringify(data), { status: upstream.status, headers: { ...cors, "content-type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: { message: error instanceof Error ? error.message : String(error) } }), {
      status: 500, headers: { ...cors, "content-type": "application/json" },
    });
  }
});
