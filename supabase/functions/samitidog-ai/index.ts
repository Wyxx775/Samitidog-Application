// Supabase Edge Function: Gemini proxy. The Gemini API key stays server-side.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "content-type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: { message: "Method not allowed" } }, 405);

  try {
    const key = Deno.env.get("GEMINI_API_KEY");
    if (!key) throw new Error("Secret GEMINI_API_KEY manquant dans Supabase.");

    const body = await req.json();
    if (!Array.isArray(body.contents) || body.contents.length === 0) {
      throw new Error("Conversation vide.");
    }

    const payload: Record<string, unknown> = {
      contents: body.contents,
      generationConfig: {
        maxOutputTokens: 4096,
        thinkingConfig: { thinkingLevel: "LOW" },
      },
    };
    if (Array.isArray(body.tools) && body.tools.length) payload.tools = body.tools;

    const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent";
    let lastError = "Gemini n'a pas répondu.";

    // Retry transient Google overloads/timeouts instead of failing on the first attempt.
    for (let attempt = 1; attempt <= 2; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 45000);

      try {
        const upstream = await fetch(endpoint, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-goog-api-key": key,
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        const raw = await upstream.text();
        let data: any;
        try {
          data = raw ? JSON.parse(raw) : {};
        } catch {
          throw new Error(`Réponse Google illisible (HTTP ${upstream.status}).`);
        }

        if (upstream.ok) return json(data, upstream.status);

        const detail = data?.error?.message || `Erreur Google HTTP ${upstream.status}`;
        lastError = detail;

        const retryable = [429, 500, 502, 503, 504].includes(upstream.status);
        if (!retryable || attempt === 2) {
          console.error("Gemini upstream error", upstream.status, detail);
          return json({ error: { message: detail } }, upstream.status);
        }
      } catch (error) {
        lastError = error instanceof Error && error.name === "AbortError"
          ? "Gemini a dépassé le délai de 45 secondes."
          : (error instanceof Error ? error.message : String(error));

        if (attempt === 2) {
          console.error("Gemini request failed", lastError);
          throw new Error(lastError);
        }
      } finally {
        clearTimeout(timeout);
      }

      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }

    throw new Error(lastError);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("samitidog-ai error", message);
    return json({ error: { message } }, 500);
  }
});
