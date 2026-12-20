import { NextRequest } from "next/server";
import { chatJson, isAiConfigured } from "@/lib/ai/telnyx-ai";
import { createClient } from "@/lib/supabase/server";
import { checkAIRateLimit } from "@/lib/ai/rate-limiter";

export async function POST(req: NextRequest) {
  // SECURITY: same as follow-up — require auth + rate limit to prevent
  // anonymous AI bill drain.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { allowed, used, limit } = await checkAIRateLimit(user.id);
  if (!allowed) {
    return Response.json(
      { error: "Rate limit exceeded", used, limit },
      { status: 429 },
    );
  }

  const { transcript, contactName, company, duration } =
    await req.json() as {
      transcript: string;
      contactName: string;
      company: string;
      duration: string;
    };

  if (!isAiConfigured()) {
    return Response.json({ error: "AI service is not configured" }, { status: 503 });
  }

  try {
    const { data } = await chatJson<Record<string, unknown>>(
      `Contact: ${contactName} at ${company}. Duration: ${duration}.\n\nTranscript:\n${transcript}`,
      {
        system:
          "You are a sales call analyst. Summarize the call concisely (3-4 sentences), identify sentiment (positive/neutral/negative), suggest the best next action, and list 2-3 key topics discussed. Respond with one JSON object with keys: summary, sentiment, nextAction, keyTopics (array). No markdown.",
        maxTokens: 2000,
      },
    );
    return Response.json(data);
  } catch (err) {
    console.error("[AI summary] failed:", String(err).slice(0, 300));
    return Response.json({ error: "AI summary is unavailable right now" }, { status: 502 });
  }
}
