/** Why the next person is next, in the words you would use yourself. */
export interface NextLead { status: string; callbackAt: string | null; tries: number; lastAt: string | null; pickedUp?: boolean; talk?: number; talkAt?: string | null }

const length = (s: number) => (s >= 60 ? `${Math.round(s / 60)} min` : `${s} sec`);

const day = (iso: string, now: Date) => {
  const gap = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86_400_000);
  return gap <= 0 ? 'today' : gap === 1 ? 'yesterday' : `on ${new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
};

export function reasonFor(l: NextLead, now: Date = new Date()): string {
  if (l.status === 'callback' && l.callbackAt) {
    const late = new Date(l.callbackAt) < now;
    const when = day(l.callbackAt, now);
    return `${late ? 'Call promised' : 'Call back'} ${when === 'today' ? 'for' : `${when},`} ${new Date(l.callbackAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  }
  if (l.status === 'interested') return 'Said they are interested';
  if ((l.talk ?? 0) >= 30) return `Talked ${length(l.talk ?? 0)}${l.talkAt ? ` ${day(l.talkAt, now)}` : ''}`;
  if (l.pickedUp) return (l.talk ?? 0) > 0 ? `Hung up after ${length(l.talk ?? 0)}` : 'Picked up before';
  if (l.tries > 0) return `No answer, tried ${l.tries === 1 ? 'once' : `${l.tries} times`}`;
  return 'Never called';
}
