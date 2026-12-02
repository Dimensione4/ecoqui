import { getTranslations } from 'next-intl/server';
import { buttonStyles } from '@/components/ui/button';
import { LogoMark } from '@/components/ui/logo';
import { Link } from '@/i18n/navigation';

export default async function NotFound() {
  const t = await getTranslations('notFound');
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6 text-center"
    >
      <LogoMark size={72} />
      <h1 className="type-headline-lg-mobile text-on-surface">{t('title')}</h1>
      <p className="type-body-lg text-on-surface-variant">{t('body')}</p>
      <Link href="/" className={buttonStyles({ size: 'lg' })}>
        {t('home')}
      </Link>
    </main>
  );
}
