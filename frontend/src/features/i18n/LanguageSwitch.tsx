'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId, type ChangeEvent } from 'react';
import { Icon } from '@/components/ui/icon';
import { usePathname, useRouter } from '@/i18n/navigation';
import { LOCALES, isLocale } from '@/i18n/routing';
import { publicConfig } from '@/lib/config';
import { ItalianFlag } from './ItalianFlag';
import { usePopoverNotice } from './usePopoverNotice';

export interface LanguageSwitchProps {
  /** Di default segue NEXT_PUBLIC_ENABLE_LANGUAGE_SWITCH (false: bandiera con avviso "Presto disponibile"). */
  enabled?: boolean;
}

/**
 * Selettore lingua. Con il flag acceso è l'elenco it/en; spento (produzione, finché l'inglese non è pronto)
 * resta un pulsante con la bandiera italiana che, toccato, avvisa che altre lingue arriveranno.
 */
export function LanguageSwitch({
  enabled = publicConfig.enableLanguageSwitch,
}: LanguageSwitchProps) {
  return enabled ? <LanguageSelect /> : <LanguageFlag />;
}

function LanguageFlag() {
  const t = useTranslations('languageSwitch');
  const { open, toggle, ref } = usePopoverNotice<HTMLDivElement>();
  const noticeId = useId();
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={t('flagLabel')}
        aria-describedby={open ? noticeId : undefined}
        onClick={toggle}
        className="glass-1 grid touch-target place-items-center rounded-full"
      >
        <ItalianFlag size={28} />
      </button>
      {/* Regione sempre presente: i lettori di schermo annunciano il testo quando compare. */}
      <div aria-live="polite" className="absolute top-full right-0 z-40">
        {open ? (
          <p
            id={noticeId}
            className="glass-3 mt-2 w-max max-w-[16rem] rounded-lg px-4 py-2 type-body-md text-on-surface"
          >
            {t('comingSoonLanguages')}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function LanguageSelect() {
  const t = useTranslations('languageSwitch');
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const selectId = useId();

  function onChange(event: ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value;
    if (isLocale(next)) router.replace(pathname, { locale: next });
  }

  return (
    <span className="glass-1 inline-flex items-center gap-1 rounded-full pr-2 pl-3">
      <Icon name="language" size="1.25rem" className="text-primary" />
      <label htmlFor={selectId} className="sr-only">
        {t('label')}
      </label>
      <select
        id={selectId}
        value={locale}
        onChange={onChange}
        className="touch-target cursor-pointer rounded-full bg-transparent py-2 pr-1 type-label-lg text-on-surface"
      >
        {LOCALES.map((code) => (
          <option key={code} value={code}>
            {t(code)}
          </option>
        ))}
      </select>
    </span>
  );
}
