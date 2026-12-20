import { AwsClient } from 'aws4fetch';

/**
 * Call recordings live in the voice provider's S3-compatible cloud storage
 * (same API key as voice and AI). Paths stored on calls.recording_supabase_path
 * carry the prefix `cloud:`; older rows without it stay in the database
 * storage bucket and keep working.
 *
 * Playback links come from the provider's presigned-URL API, never from S3
 * presigning, which would expose the API key inside the URL.
 */

export const CLOUD_PATH_PREFIX = 'cloud:';

const DEFAULT_REGION = 'us-east-1';
const DEFAULT_BUCKET = 'growthdialer-call-recordings';

function apiKey(): string | null {
  return process.env.TELNYX_API_KEY?.trim() || null;
}

export function isCloudStorageConfigured(): boolean {
  return Boolean(apiKey()) && process.env.RECORDING_STORAGE !== 'database';
}

function region(): string {
  return process.env.TELNYX_STORAGE_REGION?.trim() || DEFAULT_REGION;
}

function bucket(): string {
  return process.env.TELNYX_STORAGE_BUCKET?.trim() || DEFAULT_BUCKET;
}

export function isCloudPath(path: string | null | undefined): path is string {
  return typeof path === 'string' && path.startsWith(CLOUD_PATH_PREFIX);
}

export function toCloudPath(key: string): string {
  return `${CLOUD_PATH_PREFIX}${key}`;
}

function keyOf(path: string): string {
  return path.slice(CLOUD_PATH_PREFIX.length);
}

function client(): AwsClient {
  const key = apiKey();
  if (!key) throw new Error('Recording storage is not configured');
  return new AwsClient({ accessKeyId: key, secretAccessKey: key, service: 's3', region: region() });
}

function objectUrl(key: string): string {
  const encoded = key.split('/').map(encodeURIComponent).join('/');
  return `https://${region()}.telnyxcloudstorage.com/${bucket()}/${encoded}`;
}

async function ensureBucket(aws: AwsClient): Promise<void> {
  const res = await aws.fetch(`https://${region()}.telnyxcloudstorage.com/${bucket()}`, {
    method: 'PUT',
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok && res.status !== 409) {
    const body = await res.text().catch(() => '');
    throw new Error(`bucket create → ${res.status}: ${body.slice(0, 200)}`);
  }
  console.log('[REC-CLOUD] bucket ready:', bucket(), region());
}

/** Upload audio; creates the bucket on first use. Returns the stored path. */
export async function uploadRecordingToCloud(
  key: string,
  buffer: ArrayBuffer,
  contentType: string,
): Promise<string> {
  const aws = client();
  const put = () => aws.fetch(objectUrl(key), {
    method: 'PUT',
    body: buffer,
    headers: { 'Content-Type': contentType },
    signal: AbortSignal.timeout(60_000),
  });

  let res = await put();
  if (res.status === 404) {
    await ensureBucket(aws);
    res = await put();
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`upload → ${res.status}: ${body.slice(0, 200)}`);
  }
  return toCloudPath(key);
}

export async function downloadRecordingFromCloud(
  path: string,
): Promise<{ buffer: ArrayBuffer; contentType: string }> {
  const res = await client().fetch(objectUrl(keyOf(path)), {
    method: 'GET',
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    throw new Error(`download → ${res.status}`);
  }
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength === 0) throw new Error('Stored audio is 0 bytes');
  return { buffer, contentType: res.headers.get('content-type') || 'audio/mpeg' };
}

/** Time-limited playback link from the provider's presigned-URL API. */
export async function createCloudPlaybackUrl(path: string, ttlSeconds: number): Promise<string | null> {
  const key = apiKey();
  if (!key) return null;
  const objectKey = keyOf(path).split('/').map(encodeURIComponent).join('/');
  const url = `https://api.telnyx.com/v2/storage/buckets/${encodeURIComponent(bucket())}/${objectKey}/presigned_url`;

  // Unverified accounts are limited to 5-minute links: retry with that cap.
  for (const ttl of [ttlSeconds, Math.min(ttlSeconds, 300)]) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        const data = (await res.json()) as { data?: { presigned_url?: string } };
        if (data.data?.presigned_url) return data.data.presigned_url;
      } else {
        console.warn('[REC-CLOUD] presigned url failed:', res.status, (await res.text().catch(() => '')).slice(0, 200));
      }
    } catch (err) {
      console.warn('[REC-CLOUD] presigned url error:', String(err).slice(0, 200));
    }
    if (ttl <= 300) break;
  }
  return null;
}
