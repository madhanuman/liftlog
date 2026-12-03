import { describe, expect, it } from 'vitest';
import { pickGreeting } from './greeting';

describe('Begrüssungsbild', () => {
  it('nie zweimal hintereinander', () => {
    const files = ['hello_01.webp', 'hello_02.webp', 'hello_03.webp'];
    for (let i = 0; i < 50; i++) expect(pickGreeting(files, 'hello_02.webp')).not.toBe('hello_02.webp');
  });
  it('ein Bild oder keins', () => {
    expect(pickGreeting(['hello_01.webp'], 'hello_01.webp')).toBe('hello_01.webp');
    expect(pickGreeting([], null)).toBeNull();
  });
});
