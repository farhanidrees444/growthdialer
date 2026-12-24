/**
 * Single source of truth for public feature status
 * (Live / Beta / In development / Roadmap).
 *
 * Every marketing surface that labels a feature — homepage pillars, the
 * "Live today" list, the stack band, AI agent cards, /roadmap, /pricing —
 * reads from here so a feature never carries two different labels.
 * Move a feature between statuses ONLY when it ships in the product: a customer on
 * the plan that includes it can open it in the app (/v2) today.
 *
 * - live:    shipped and usable in production today
 * - beta:    in the product, still limited or being hardened
 * - dev:     waitlist connectors being built (mirrors the /integrations board)
 * - roadmap: planned, not available in any plan
 */

export type FeatureStatus = 'live' | 'beta' | 'dev' | 'roadmap';

export const STATUS_LABEL: Record<FeatureStatus, string> = {
  live: 'Live',
  beta: 'Beta',
  dev: 'In development',
  roadmap: 'Roadmap',
};

export type FeatureDef = { name: string; status: FeatureStatus };

export const FEATURES = {
  browserCalling: { name: 'Browser-based calling', status: 'live' },
  powerDialer: { name: 'Power dialer', status: 'live' },
  parallelDialer: { name: 'Parallel dialer', status: 'live' },
  callRecording: { name: 'Call recording', status: 'live' },
  transcription: { name: 'AI transcription', status: 'live' },
  callSummaries: { name: 'AI call summaries', status: 'live' },
  inbox: { name: 'Missed-call Inbox and voicemail', status: 'live' },
  conversationIntelligence: { name: 'Reports from your calls', status: 'live' },
  liveCoaching: { name: 'Live coaching (listen in, whisper, join)', status: 'roadmap' },
  voicemailDrop: { name: 'Voicemail drop', status: 'live' },
  leadManagement: { name: 'Lead management', status: 'live' },
  analytics: { name: 'Analytics', status: 'live' },
  numberHealth: { name: 'Number health', status: 'live' },
  hubspot: { name: 'HubSpot', status: 'dev' },
  sequences: { name: 'Sequences (call cadences)', status: 'roadmap' },
  aiVoiceAgents: { name: 'AI voice agents', status: 'roadmap' },
  aiReceptionist: { name: 'AI Receptionist', status: 'live' },
  salesforce: { name: 'Salesforce', status: 'dev' },
  zapier: { name: 'Zapier', status: 'dev' },
  slack: { name: 'Slack', status: 'dev' },
  webhooks: { name: 'Webhooks', status: 'roadmap' },
  publicApi: { name: 'Public API', status: 'roadmap' },
  numberPorting: { name: 'Bring your own numbers (porting)', status: 'roadmap' },
  buyerIntent: { name: 'Advanced buyer intent', status: 'roadmap' },
  multichannel: { name: 'Connected multichannel outreach', status: 'roadmap' },
  workflowAutomation: { name: 'Advanced workflow automation', status: 'roadmap' },
} as const satisfies Record<string, FeatureDef>;

export type FeatureId = keyof typeof FEATURES;

export function featureStatus(id: FeatureId): FeatureStatus {
  return FEATURES[id].status;
}

export function featureLabel(id: FeatureId): string {
  return STATUS_LABEL[FEATURES[id].status];
}

function namesWith(status: FeatureStatus, ids: readonly FeatureId[]): string[] {
  return ids.filter((id) => FEATURES[id].status === status).map((id) => FEATURES[id].name);
}

/** Homepage "Live today" list, in display order. */
export const HOME_LIVE_ITEMS = namesWith('live', [
  'browserCalling',
  'powerDialer',
  'parallelDialer',
  'callRecording',
  'transcription',
  'callSummaries',
  'conversationIntelligence',
  'inbox',
  'aiReceptionist',
  'leadManagement',
  'numberHealth',
]);

/** Homepage roadmap list, in display order. */
export const HOME_ROADMAP_ITEMS = namesWith('roadmap', [
  'aiVoiceAgents',
  'liveCoaching',
  'sequences',
  'buyerIntent',
  'multichannel',
  'workflowAutomation',
  'publicApi',
]);
