/** The microphone and speaker picked on this computer. Empty means the computer's own choice. */
const KEYS = { mic: 'gd_v2_mic', speaker: 'gd_v2_speaker' } as const;
export type SoundKind = keyof typeof KEYS;

export function soundChoice(kind: SoundKind): string {
  try { return localStorage.getItem(KEYS[kind]) ?? ''; } catch { return ''; }
}
export function saveSoundChoice(kind: SoundKind, id: string): void {
  try { if (id) localStorage.setItem(KEYS[kind], id); else localStorage.removeItem(KEYS[kind]); } catch { /* the choice lasts until the page closes */ }
}

/** Plays an audio element through the picked speaker. False when the browser cannot. */
export async function playThrough(el: HTMLAudioElement | null, id: string): Promise<boolean> {
  const out = el as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null;
  if (!out?.setSinkId) return false;
  try { await out.setSinkId(id); return true; } catch { return false; }
}
