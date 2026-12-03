import { describe, expect, it } from 'vitest';
import { gitBlobSha } from './gitsha';

describe('gitBlobSha', () => {
  it('gleich wie git hash-object', async () => {
    // printf 'hello\n' | git hash-object --stdin
    expect(await gitBlobSha(new TextEncoder().encode('hello\n'))).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
    expect(await gitBlobSha(new Blob(['hello\n']))).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
  });
});
