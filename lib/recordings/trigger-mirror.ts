import { createServiceClient } from '@/lib/supabase/service';
import { mirrorCallRecordingToStorage } from '@/lib/recordings/storage';

/** Copies a recording into our own storage. Waits for the copy: work left running after the reply is cut off. */
export async function mirrorRecording(
  callId: string,
  userId: string,
  recordingUrl: string,
  existingPath?: string | null,
  logPrefix = '[REC-STORAGE]',
): Promise<void> {
    const supabase = createServiceClient();
    if (!supabase) {
      console.error(`${logPrefix} Service client unavailable — cannot mirror call ${callId}`);
      return;
    }

    const result = await mirrorCallRecordingToStorage(supabase, {
      callId,
      userId,
      recordingUrl,
      existingPath,
    });

    if (!result.ok) {
      console.error(`${logPrefix} Mirror failed for call ${callId}:`, result.error);
      return;
    }
    if (!result.skipped) {
      console.log(`${logPrefix} Mirror complete for call ${callId} → ${result.path}`);
    }
}
