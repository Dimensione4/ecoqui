/**
 * Benvenuto (onboarding): lo mostriamo alla prima apertura dell'app installata, non a chi
 * arriva dal web. Così motori di ricerca e visitatori trovano subito la mappa in `/`,
 * mentre chi apre la PWA dall'icona vede una volta sola la presentazione.
 * Nel localStorage resta solo un flag non personale.
 */
export const WELCOME_STORAGE_KEY = 'ecoqui.welcome-seen';

/** Mostrare il benvenuto? Solo nell'app installata (display-mode: standalone) e una volta sola. */
export function shouldShowWelcome({ standalone, seen }: { standalone: boolean; seen: boolean }) {
  return standalone && !seen;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function hasSeenWelcome(storage: StorageLike | null): boolean {
  try {
    return storage?.getItem(WELCOME_STORAGE_KEY) === '1';
  } catch {
    // Storage bloccato (navigazione privata, policy): meglio non insistere col benvenuto.
    return true;
  }
}

export function markWelcomeSeen(storage: StorageLike | null): void {
  try {
    storage?.setItem(WELCOME_STORAGE_KEY, '1');
  } catch {
    // niente da fare: al massimo il benvenuto si rivede.
  }
}

export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone;
  return window.matchMedia('(display-mode: standalone)').matches || iosStandalone === true;
}
