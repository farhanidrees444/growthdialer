import 'server-only';
import { cache } from 'react';
import { connection } from 'next/server';

/** One clock reading per request, shared by the shell and the page (keeps render pure). */
export const requestNow = cache(async (): Promise<number> => {
  await connection();
  return Date.now();
});
