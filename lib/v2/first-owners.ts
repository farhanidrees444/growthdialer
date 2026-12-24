/** What cannot be proven without a real call is tried out on the owner's account first. */
export const FIRST_OWNERS = '03bbeb3b-0447-4db4-8fde-7a8afaac4a3f';

/** `setting` is a list of account ids from the server settings. `all` opens it to everyone. */
export function openFor(setting: string | undefined, userId: string): boolean {
  const allowed = (setting || FIRST_OWNERS).split(',').map((s) => s.trim());
  return allowed.includes('all') || allowed.includes(userId);
}
