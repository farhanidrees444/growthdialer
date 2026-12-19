/**
 * Local ringback tone for outbound browser calls (US cadence: 440 + 480 Hz,
 * 2 s on / 4 s off). The far end usually signals "180 Ringing" without audio,
 * so without this the caller hears silence until the call is answered.
 */
let ctx: AudioContext | null = null;
let stopFn: (() => void) | null = null;

export function startRingback(): void {
  if (typeof window === 'undefined' || stopFn) return;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = ctx ?? new AC();
    void ctx.resume().catch(() => undefined);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);
    const oscs = [440, 480].map((f) => {
      const o = ctx!.createOscillator();
      o.frequency.value = f;
      o.connect(gain);
      o.start();
      return o;
    });
    let on = false;
    const tick = () => {
      on = !on;
      if (ctx && gain) gain.gain.setTargetAtTime(on ? 0.12 : 0, ctx.currentTime, 0.01);
      timer = setTimeout(tick, on ? 2000 : 4000);
    };
    let timer: ReturnType<typeof setTimeout> = setTimeout(tick, 0);
    stopFn = () => {
      clearTimeout(timer);
      try {
        gain.gain.value = 0;
        oscs.forEach((o) => o.stop());
        gain.disconnect();
      } catch {
        /* already stopped */
      }
    };
  } catch {
    stopFn = null;
  }
}

export function stopRingback(): void {
  const fn = stopFn;
  stopFn = null;
  fn?.();
}
