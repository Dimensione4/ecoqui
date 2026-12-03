'use client';

import { useTranslations } from 'next-intl';
import { Icon, type IconName } from '@/components/ui/icon';
import { fabClassName } from '@/components/ui/fab';
import { Icon3D, type Icon3DName } from '@/components/ui/icon3d';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/cn';

const ITEMS = [
  { href: '/', key: 'map', icon: 'map', illustration: 'map' },
  { href: '/segnala', key: 'report', icon: 'add', fab: true },
  { href: '/attivita', key: 'activity', icon: 'checklist', illustration: 'clipboard' },
  { href: '/profilo', key: 'profile', icon: 'person', illustration: 'profile' },
] as const satisfies ReadonlyArray<{
  href: string;
  key: string;
  icon: IconName;
  illustration?: Icon3DName;
  fab?: boolean;
}>;

export function isActivePath(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

/** Barra inferiore: Mappa, Segnala (FAB da 56px in evidenza), Attività, Profilo. Sempre con etichetta. */
export function BottomNav() {
  const t = useTranslations('nav');
  const pathname = usePathname();

  return (
    <nav aria-label={t('label')} className="glass-3 pb-safe relative z-30 rounded-t-xl">
      <ul className="grid grid-cols-4 items-end px-2 pt-2 pb-2">
        {ITEMS.map((item) => {
          const active = isActivePath(pathname, item.href);
          const isFab = 'fab' in item && item.fab;
          return (
            <li key={item.href} className="flex justify-center">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex touch-target flex-col items-center justify-end gap-1 rounded-lg px-2 py-1 type-label-lg',
                  isFab
                    ? '-mt-7 text-primary'
                    : active
                      ? 'text-primary'
                      : 'text-on-surface-variant',
                )}
              >
                {isFab ? (
                  <span className={cn(fabClassName, 'ring-4 ring-white')}>
                    <Icon name={item.icon} size="1.75rem" />
                  </span>
                ) : (
                  <span
                    className={cn(
                      'flex h-8 w-16 items-center justify-center rounded-full transition-colors duration-150',
                      active && 'bg-brand-mint-wash ring-1 ring-primary/15',
                    )}
                  >
                    {'illustration' in item ? (
                      <Icon3D
                        name={item.illustration}
                        size={28}
                        priority
                        className={cn('transition-[filter,opacity] duration-150', !active && 'opacity-90')}
                      />
                    ) : (
                      <Icon name={item.icon} />
                    )}
                  </span>
                )}
                <span className={cn(active && 'font-bold')}>{t(item.key)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
