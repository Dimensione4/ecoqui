import { getRequestConfig } from 'next-intl/server';
import en from '../../messages/en.json';
import it from '../../messages/it.json';
import { DEFAULT_LOCALE, isLocale, type Locale } from './routing';

const messages: Record<Locale, typeof it> = { it, en };

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale: Locale = isLocale(requested) ? requested : DEFAULT_LOCALE;
  return {
    locale,
    messages: messages[locale],
    // Le date si mostrano sempre all'ora italiana (primo pilota: Bariano), sia sul server sia nel browser.
    timeZone: 'Europe/Rome',
  };
});
