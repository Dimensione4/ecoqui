import { render, type RenderOptions } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import en from '../../messages/en.json';
import it from '../../messages/it.json';

const MESSAGES = { it, en } as const;

/** Rende un componente dentro il provider di next-intl (default: italiano). */
export function renderWithIntl(
  ui: ReactElement,
  {
    locale = 'it',
    ...options
  }: { locale?: keyof typeof MESSAGES } & Omit<RenderOptions, 'wrapper'> = {},
) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
        {children}
      </NextIntlClientProvider>
    );
  }
  return render(ui, { wrapper: Wrapper, ...options });
}

export { it as itMessages, en as enMessages };
