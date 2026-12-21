import type { SupabaseClient } from '@supabase/supabase-js';
import {
  fetchCredentialSipUsername,
  fetchCredentialToken,
  telephonyCredentialExists,
  fetchCredentialConnectionId,
} from '@/lib/voice/credential-discovery';
import { invalidateCredentialCache } from '@/lib/voice/credential-cache';
import {
  readVoiceApiKey,
} from '@/lib/voice/read-env';
import { getActiveVoiceConnectionId } from '@/lib/voice/configure-connection';

const TELNYX_API = 'https://api.telnyx.com/v2';

export { fetchCredentialToken, fetchCredentialSipUsername };

async function createUserCredential(userId: string, connectionId: string): Promise<string | null> {
  const apiKey = readVoiceApiKey();
  if (!connectionId || !apiKey) return null;

  const res = await fetch(`${TELNYX_API}/telephony_credentials`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      connection_id: connectionId,
      name: `gd-${userId.slice(0, 8)}`,
    }),
  });

  if (!res.ok) {
    console.error('[VOICE] create credential failed:', res.status, (await res.text()).slice(0, 200));
    return null;
  }
  const json = await res.json() as { data?: { id?: string } };
  return json.data?.id ?? null;
}

async function saveUserCredentialId(
  supabase: SupabaseClient,
  userId: string,
  credentialId: string | null,
): Promise<void> {
  await supabase
    .from('user_settings')
    .upsert(
      { user_id: userId, telnyx_telephony_credential_id: credentialId },
      { onConflict: 'user_id' },
    );
}

export async function resolvePerUserCredentialId(
  supabase: SupabaseClient,
  userId: string,
): Promise<string | null> {
  const connectionId = await getActiveVoiceConnectionId();
  if (!connectionId) return null;

  const { data: settings } = await supabase
    .from('user_settings')
    .select('telnyx_telephony_credential_id')
    .eq('user_id', userId)
    .maybeSingle();

  const stored = settings?.telnyx_telephony_credential_id as string | undefined;
  if (stored) {
    const parent = await fetchCredentialConnectionId(stored);
    if (parent && parent !== connectionId) {
      console.warn('[VOICE] recreating credential — stored on wrong SIP connection | user:', userId);
      await saveUserCredentialId(supabase, userId, null);
    } else {
      const token = await fetchCredentialToken(stored, { bypassNegativeCache: true });
      if (token) return stored;

      const apiKey = readVoiceApiKey();
      if (apiKey) {
        const exists = await telephonyCredentialExists(apiKey, stored);
        if (!exists) {
          await saveUserCredentialId(supabase, userId, null);
        } else {
          invalidateCredentialCache(stored);
          const retryToken = await fetchCredentialToken(stored, {
            fresh: true,
            bypassNegativeCache: true,
          });
          if (retryToken) return stored;
        }
      }
    }
  }

  const created = await createUserCredential(userId, connectionId);
  if (created) {
    await saveUserCredentialId(supabase, userId, created);
    return created;
  }

  // No fallback to a shared credential: two people signed in on the same
  // voice identity would receive each other's calls. Fail closed instead, so
  // the browser shows "line not ready" and retries.
  console.error('[VOICE] could not create a credential for user:', userId);
  return null;
}

/**
 * Credential the browser WebRTC client registers with, and therefore the one
 * every server-dialed leg (inbound ring, parallel-dial bridge, coach) must
 * target. The browser logs in with the user's own credential
 * (/api/voice/token → resolvePerUserCredentialId), so this is always the
 * per-user credential. The old shared credential (TELNYX_TELEPHONY_CREDENTIAL_ID)
 * is only a fallback inside resolvePerUserCredentialId when a user credential
 * cannot be created; bridging to it rang a SIP endpoint no browser was on.
 */
export async function resolveActiveCredentialId(
  supabase: SupabaseClient,
  userId: string,
): Promise<string | null> {
  return resolvePerUserCredentialId(supabase, userId);
}
