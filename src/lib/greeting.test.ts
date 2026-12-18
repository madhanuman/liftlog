import { describe, expect, it } from 'vitest';
import { dayPhase, pickGreeting } from './greeting';

describe('Begrüssungsbild', () => {
  it('wechselt die Farben und Begrüssung nach der lokalen Uhr', () => {
    expect([0, 4, 5, 10, 11, 16, 17, 20, 21, 23].map(dayPhase)).toEqual([
      'night',
      'night',
      'morning',
      'morning',
      'day',
      'day',
      'evening',
      'evening',
      'night',
      'night',
    ]);
  });
  it('nie zweimal hintereinander', () => {
    const files = ['hello_01.webp', 'hello_02.webp', 'hello_03.webp'];
    for (let i = 0; i < 50; i++) expect(pickGreeting(files, 'hello_02.webp')).not.toBe('hello_02.webp');
  });
  it('bevorzugt morgens und abends andere Motive und vermeidet direkte Wiederholung', () => {
    const files = ['hello_goku.webp', 'hello_toji.webp'];
    expect(pickGreeting(files, null, () => 0.9, 9)).toBe(files[0]);
    expect(pickGreeting(files, null, () => 0.9, 21)).toBe(files[1]);
    expect(pickGreeting(files, files[1], () => 0.9, 21)).toBe(files[0]);
  });
  it('ein Bild oder keins', () => {
    expect(pickGreeting(['hello_01.webp'], 'hello_01.webp')).toBe('hello_01.webp');
    expect(pickGreeting([], null)).toBeNull();
  });
});
