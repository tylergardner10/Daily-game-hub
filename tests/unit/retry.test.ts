import { describe, expect, it } from 'vitest';
import { withRetry } from '../../src/core/retry';

const fail = (code: string) => Object.assign(new Error(code), { code });

describe('withRetry', () => {
  it('succeeds after a few brief failures (phone back from the sign-in tab)', async () => {
    let n = 0;
    const v = await withRetry(async () => {
      if (++n < 3) throw fail('unavailable');
      return 'ok';
    }, 4, 1);
    expect(v).toBe('ok');
    expect(n).toBe(3);
  });

  it('gives up after the last try', async () => {
    let n = 0;
    await expect(withRetry(async () => { n++; throw fail('unavailable'); }, 4, 1)).rejects.toThrow('unavailable');
    expect(n).toBe(4);
  });

  it('does not retry a refusal from the rules', async () => {
    let n = 0;
    await expect(withRetry(async () => { n++; throw fail('permission-denied'); }, 4, 1)).rejects.toThrow('permission-denied');
    expect(n).toBe(1);
  });
});
