import { getTranslations } from 'next-intl/server';
import { LogoMark } from '@/components/ui/logo';
import { LanguageSwitch } from '@/features/i18n/LanguageSwitch';
import { Link } from '@/i18n/navigation';

/** Intestazione condivisa: logo (torna alla mappa) e lingua (bandiera con avviso finché l'inglese non è pronto). */
export async function AppHeader() {
  const t = await getTranslations('header');
  return (
    <header className="glass-2 pt-safe relative z-30 flex items-center justify-between gap-3 px-4 py-2">
      <Link
        href="/"
        aria-label={t('homeLabel')}
        className="flex touch-target items-center gap-2 rounded-full"
      >
        <LogoMark size={40} />
        <span className="type-headline-sm text-primary">Ecoqui</span>
      </Link>
      <LanguageSwitch />
    </header>
  );
}
