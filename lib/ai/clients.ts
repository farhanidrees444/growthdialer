import { chatJson, generateEmbedding } from '@/lib/ai/telnyx-ai';

export { generateEmbedding };

export interface AIAnalysis {
  summary: string[];
  sentiment: 'positive' | 'neutral' | 'negative';
  sentiment_score: number;
  talking_points: string[];
  objections: string[];
  buying_signals: string[];
  next_steps: string;
  suggested_disposition: string;
  memories_to_save: Array<{
    type: 'preference' | 'objection' | 'interest' | 'fact';
    content: string;
    importance: number;
  }>;
}

const ANALYSIS_PROMPT = (
  transcript: string,
  companyName: string,
  industry: string,
  jobTitle: string,
  previousMemories: string,
) => `You are an AI sales call analyst. Analyze this call transcript and extract structured insights.

LEAD CONTEXT:
Company: ${companyName}
Industry: ${industry}
Job Title: ${jobTitle}

PREVIOUS INTERACTIONS (from AI memory):
${previousMemories || 'No previous interactions on record.'}

CALL TRANSCRIPT:
${transcript}

Return ONLY valid JSON with no markdown, no code fences:
{
  "summary": ["bullet 1", "bullet 2", "bullet 3"],
  "sentiment": "positive",
  "sentiment_score": 0.7,
  "talking_points": ["topic 1", "topic 2"],
  "objections": ["objection 1"],
  "buying_signals": ["signal 1"],
  "next_steps": "Follow up with pricing proposal by Friday",
  "suggested_disposition": "callback",
  "memories_to_save": [
    { "type": "objection", "content": "Concerned about pricing", "importance": 0.8 }
  ]
}

Valid dispositions: interested, callback, not_interested, meeting_booked, voicemail, wrong_number
Memory types: preference, objection, interest, fact`;

/** Analyse a call transcript on the voice provider's AI platform. */
export async function analyzeCall(
  transcript: string,
  companyName: string,
  industry: string,
  jobTitle: string,
  previousMemories: string,
): Promise<{ analysis: AIAnalysis; model: string }> {
  const prompt = ANALYSIS_PROMPT(transcript, companyName, industry, jobTitle, previousMemories);
  const { data, model } = await chatJson<AIAnalysis>(prompt, { temperature: 0.3 });
  return {
    analysis: {
      summary: Array.isArray(data.summary) ? data.summary : [],
      sentiment: data.sentiment ?? 'neutral',
      sentiment_score: typeof data.sentiment_score === 'number' ? data.sentiment_score : 0,
      talking_points: Array.isArray(data.talking_points) ? data.talking_points : [],
      objections: Array.isArray(data.objections) ? data.objections : [],
      buying_signals: Array.isArray(data.buying_signals) ? data.buying_signals : [],
      next_steps: data.next_steps ?? '',
      suggested_disposition: data.suggested_disposition ?? '',
      memories_to_save: Array.isArray(data.memories_to_save) ? data.memories_to_save : [],
    },
    model,
  };
}
