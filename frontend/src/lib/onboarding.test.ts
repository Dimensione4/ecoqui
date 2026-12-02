import { describe, expect, it } from 'vitest';
import {
  WELCOME_STORAGE_KEY,
  hasSeenWelcome,
  markWelcomeSeen,
  shouldShowWelcome,
} from './onboarding';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe('benvenuto alla prima apertura', () => {
  it("solo nell'app installata e una volta sola", () => {
    expect(shouldShowWelcome({ standalone: true, seen: false })).toBe(true);
    expect(shouldShowWelcome({ standalone: true, seen: true })).toBe(false);
    expect(shouldShowWelcome({ standalone: false, seen: false })).toBe(false);
  });

  it('ricorda di averlo mostrato', () => {
    const storage = memoryStorage();
    expect(hasSeenWelcome(storage)).toBe(false);
    markWelcomeSeen(storage);
    expect(storage.getItem(WELCOME_STORAGE_KEY)).toBe('1');
    expect(hasSeenWelcome(storage)).toBe(true);
  });

  it('con lo storage bloccato non insiste e non va in errore', () => {
    const blocked = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(hasSeenWelcome(blocked)).toBe(true);
    expect(() => markWelcomeSeen(blocked)).not.toThrow();
    expect(hasSeenWelcome(null)).toBe(false);
  });
});
