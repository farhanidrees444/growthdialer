/** Why one person of a list cannot be called, while the others can. A list goes on past them by itself. */
const ONLY_THEM = new Set(['dnc', 'calling_hours', 'sample', 'own_number', 'bad_number']);
export const isOnlyThem = (reason: unknown): boolean => typeof reason === 'string' && ONLY_THEM.has(reason);
