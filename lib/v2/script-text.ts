/** The rep's own talk track, with the lead's details filled in. */
export const STARTER_SCRIPT = `Hi {name}, this is ____ from ____. I know I am calling out of the blue. Do you have half a minute?

The reason I am calling: ____

How are you handling that at {company} today?

Would it make sense to look at it together for 15 minutes this week?`;

export const MAX_SCRIPT = 4000;

/** Fills {name} and {company}. Without them the sentence still reads well. */
export function fillScript(script: string, lead: { name: string | null; company: string | null }): string {
  const first = lead.name?.trim().split(/\s+/)[0] ?? '';
  return script
    .replace(/[ ]?\{name\}/gi, (m) => (first ? `${m.startsWith(' ') ? ' ' : ''}${first}` : m.startsWith(' ') ? '' : 'there'))
    .replace(/\{company\}/gi, lead.company?.trim() || 'your company');
}
