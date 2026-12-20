import { NextRequest } from "next/server";
import { chatJson, isAiConfigured } from "@/lib/ai/telnyx-ai";
import { createClient } from "@/lib/supabase/server";
import { checkAIRateLimit } from "@/lib/ai/rate-limiter";

export async function POST(req: NextRequest) {
  // SECURITY: require an authenticated user. Without this, an unauth POST
  // loop straight to the AI service would drain the workspace API credits.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Per-user rate limit (uses the existing rate-limiter that backs process-call)
  const { allowed, used, limit } = await checkAIRateLimit(user.id);
  if (!allowed) {
    return Response.json(
      { error: "Rate limit exceeded", used, limit },
      { status: 429 },
    );
  }

  const { outcome, contactName, company, notes } =
    await req.json() as {
      outcome: string;
      contactName: string;
      company: string;
      notes: string;
    };

  if (!isAiConfigured()) {
    return Response.json({ error: "AI service is not configured" }, { status: 503 });
  }

  try {
    const { data } = await chatJson<Record<string, unknown>>(
      `Outcome: ${outcome}. Contact: ${contactName} at ${company}. Notes: ${notes}`,
      {
        system:
          "You are a sales coach. Based on the call outcome, suggest the best next action, ideal timing, and a short follow-up message template. Respond with one JSON object with keys: action, timing, template. No markdown.",
        maxTokens: 1500,
      },
    );
    return Response.json(data);
  } catch (err) {
    console.error("[AI follow-up] failed:", String(err).slice(0, 300));
    return Response.json({ error: "AI suggestions are unavailable right now" }, { status: 502 });
  }
}
