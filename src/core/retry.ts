/**
 * Phones can be offline for a moment right after the Google sign-in tab closes (the page was in the
 * background), and Firestore then fails a read at once instead of waiting. Try a few times first.
 * A refusal from the rules is final, so that is not retried.
 */
export async function withRetry<T>(fn: () => Promise<T>, tries = 4, wait = 600): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (i >= tries - 1 || code === 'permission-denied' || code === 'invalid-argument') throw err;
      await new Promise((r) => setTimeout(r, wait * 2 ** i));
    }
  }
}
