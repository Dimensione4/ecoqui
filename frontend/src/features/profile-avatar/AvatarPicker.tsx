'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import { AVATARS, type AvatarKey } from './avatars';

export interface AvatarPickerProps {
  value: AvatarKey;
  onChange: (key: AvatarKey) => void;
  disabled?: boolean;
  /** name del gruppo radio (unico se ci sono più selettori nella pagina). */
  name?: string;
}

/**
 * Griglia di avatar 3D con semantica da gruppo radio (input nativi: frecce, tab e lettori di schermo
 * funzionano da soli). Ogni bersaglio è 64 px; la scelta si vede dal bordo, dallo sfondo e dal segno di spunta.
 */
export function AvatarPicker({ value, onChange, disabled, name = 'avatar' }: AvatarPickerProps) {
  const t = useTranslations('publicProfile');
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 type-title-md text-on-surface">{t('avatar.legend')}</legend>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {AVATARS.map((avatar) => {
          const checked = value === avatar.key;
          const label = t(`avatars.${avatar.key}`);
          return (
            <label key={avatar.key} className="relative block cursor-pointer">
              <input
                type="radio"
                name={name}
                value={avatar.key}
                checked={checked}
                onChange={() => onChange(avatar.key)}
                className="peer sr-only"
                aria-label={label}
              />
              <span
                className={cn(
                  'relative grid aspect-square min-h-16 place-items-center rounded-sm border-2 bg-surface-container-lowest transition-colors duration-150',
                  checked
                    ? 'border-primary bg-secondary-container'
                    : 'border-outline-variant hover:bg-brand-mint-wash',
                  'peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-tertiary-container peer-disabled:opacity-60',
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- WebP statico in public/ */}
                <img
                  src={avatar.src}
                  srcSet={`${avatar.srcSmall} 64w, ${avatar.src} 128w`}
                  sizes="56px"
                  width={56}
                  height={56}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="size-14 select-none"
                />
                {checked ? (
                  <span
                    aria-hidden="true"
                    className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-primary type-label-lg text-on-primary"
                  >
                    ✓
                  </span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
