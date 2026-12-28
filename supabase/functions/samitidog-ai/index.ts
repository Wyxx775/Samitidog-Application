// Supabase Edge Function: NVIDIA NIM proxy. The NVIDIA API key stays server-side.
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
    const key = Deno.env.get("NVIDIA_API_KEY");
    if (!key) throw new Error("Secret NVIDIA_API_KEY manquant dans Supabase.");

    const body = await req.json();
    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      throw new Error("Conversation vide ou invalide.");
    }

    const payload: Record<string, unknown> = {
      model: Deno.env.get("NVIDIA_MODEL") || "nvidia/nemotron-3.5-lightning-30b-a3b",
      messages: body.messages,
      max_tokens: 2048,
      temperature: 0.4,
      stream: false,
    };
    if (Array.isArray(body.tools) && body.tools.length) {
      payload.tools = body.tools;
      payload.tool_choice = "auto";
      payload.parallel_tool_calls = true;
    }

    let lastError = "NVIDIA n'a pas répondu.";
    for (let attempt = 1; attempt <= 1; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60000);
      try {
        const upstream = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "authorization": `Bearer ${key}`,
            "accept": "application/json",
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        const raw = await upstream.text();
        let data: any;
        try {
          data = raw ? JSON.parse(raw) : {};
        } catch {
          throw new Error(`Réponse NVIDIA illisible (HTTP ${upstream.status}).`);
        }

        if (upstream.ok) return json(data, 200);

        const detail = data?.error?.message || data?.message || `Erreur NVIDIA HTTP ${upstream.status}`;
        lastError = detail;
        const retryable = [429, 500, 502, 503, 504].includes(upstream.status);
        if (!retryable || attempt === 2) {
          console.error("NVIDIA upstream error", upstream.status, detail);
          return json({ error: { message: detail } }, upstream.status);
        }
      } catch (error) {
        lastError = error instanceof Error && error.name === "AbortError"
          ? "NVIDIA a dépassé le délai de 90 secondes."
          : (error instanceof Error ? error.message : String(error));
        if (attempt === 2) {
          console.error("NVIDIA request failed", lastError);
          throw new Error(lastError);
        }
      } finally {
        clearTimeout(timeout);
      }
      await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
    }
    throw new Error(lastError);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("samitidog-ai error", message);
    return json({ error: { message } }, 500);
  }
});
