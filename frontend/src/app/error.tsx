'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('common');
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6 text-center"
    >
      <h1 className="type-headline-lg-mobile text-on-surface">{t('error')}</h1>
      <Button size="lg" icon="replay" onClick={reset}>
        {t('retry')}
      </Button>
    </main>
  );
}
