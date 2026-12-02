'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId, type ChangeEvent } from 'react';
import { Icon } from '@/components/ui/icon';
import { usePathname, useRouter } from '@/i18n/navigation';
import { LOCALES, isLocale } from '@/i18n/routing';
import { publicConfig } from '@/lib/config';

export interface LanguageSwitchProps {
  /** Di default segue NEXT_PUBLIC_ENABLE_LANGUAGE_SWITCH (false: visibile ma disattivato). */
  enabled?: boolean;
}

/**
 * Selettore lingua. Finché il flag è spento resta visibile ma `disabled`, con tooltip "Presto disponibile"
 * (sul contenitore, perché i controlli disabilitati non mostrano il proprio title) e descrizione per i lettori di schermo.
 */
export function LanguageSwitch({
  enabled = publicConfig.enableLanguageSwitch,
}: LanguageSwitchProps) {
  const t = useTranslations('languageSwitch');
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const selectId = useId();
  const hintId = useId();

  function onChange(event: ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value;
    if (isLocale(next)) router.replace(pathname, { locale: next });
  }

  return (
    <span
      title={enabled ? undefined : t('comingSoon')}
      className="glass-1 inline-flex items-center gap-1 rounded-full pr-2 pl-3"
    >
      <Icon name="language" size="1.25rem" className="text-primary" />
      <label htmlFor={selectId} className="sr-only">
        {t('label')}
      </label>
      <select
        id={selectId}
        value={locale}
        disabled={!enabled}
        aria-describedby={enabled ? undefined : hintId}
        onChange={onChange}
        className="touch-target cursor-pointer rounded-full bg-transparent py-2 pr-1 type-label-lg text-on-surface disabled:cursor-not-allowed disabled:opacity-70"
      >
        {LOCALES.map((code) => (
          <option key={code} value={code}>
            {t(code)}
          </option>
        ))}
      </select>
      {enabled ? null : (
        <span id={hintId} className="sr-only">
          {t('comingSoon')}
        </span>
      )}
    </span>
  );
}
