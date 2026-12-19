/** Read and normalize a server env var (trim whitespace and surrounding quotes). */
export function readEnv(name: string): string | null {
  const raw = process.env[name];
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.replace(/^["']|["']$/g, '').replace(/[\r\n]+/g, '');
}

export function readTelephonyApiKey(): string | null {
  return readEnv('TELNYX_API_KEY');
}

export function readTelephonyPublicKey(): string | null {
  return readEnv('TELNYX_PUBLIC_KEY');
}

export function readCallControlAppId(): string | null {
  return readEnv('TELNYX_CALL_CONTROL_APP_ID');
}

export function readOutboundVoiceProfileId(): string | null {
  return readEnv('TELNYX_OUTBOUND_VOICE_PROFILE_ID');
}

export function readConnectionId(): string | null {
  return readEnv('TELNYX_CONNECTION_ID');
}

/**
 * Where phone numbers are assigned for inbound routing: the Voice API (call
 * control) app, so every inbound call reaches our webhook and is transferred
 * to the number owner's own browser credential (sip:<user>@sip.telnyx.com).
 * Native routing to the SIP connection cannot reach per-user browser logins
 * (the provider answers 480 subscriber absent) and would ring every tenant.
 * Falls back to the SIP connection only when no app ID is configured.
 */
export function readNumberRoutingTargetId(): string | null {
  return readEnv('TELNYX_CALL_CONTROL_APP_ID') ?? readEnv('TELNYX_CONNECTION_ID');
}

export function readMessagingProfileId(): string | null {
  return readEnv('TELNYX_MESSAGING_PROFILE_ID');
}

export function readVoiceWebhookUrl(): string | null {
  return readEnv('TELNYX_VOICE_WEBHOOK_URL');
}

export function readSmsWebhookUrl(): string | null {
  return readEnv('TELNYX_SMS_WEBHOOK_URL');
}

export function readAppUrl(): string {
  return readEnv('NEXT_PUBLIC_APP_URL') ?? 'https://app.growthdialer.com';
}

export function isTelephonyConfigured(): boolean {
  return Boolean(
    readTelephonyApiKey()
    && readConnectionId()
    && readCallControlAppId(),
  );
}

export function isMessagingConfigured(): boolean {
  return Boolean(readTelephonyApiKey() && readMessagingProfileId());
}
