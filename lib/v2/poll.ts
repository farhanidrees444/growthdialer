/**
 * Runs `task` every `ms` while the page is in view. A tab in the background asks
 * for nothing; when it is looked at again it catches up at once if a turn was missed.
 * Never use this for the presence heartbeat: a hidden tab must still ring.
 * Returns the function that stops it.
 */
export function pollWhileVisible(task: () => void, ms: number): () => void {
  let last = Date.now();
  const run = () => { last = Date.now(); task(); };
  const timer = setInterval(() => { if (document.visibilityState === 'visible') run(); }, ms);
  const back = () => { if (document.visibilityState === 'visible' && Date.now() - last >= ms) run(); };
  document.addEventListener('visibilitychange', back);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', back); };
}
