'use client';

import { useTranslations } from 'next-intl';
import { Chip } from '@/components/ui/chip';
import type { CategoryHint } from '@/lib/api/schemas';
import { CATEGORY_OPTIONS } from './model';

export interface CategoryPickerProps {
  value: CategoryHint | null;
  onChange: (value: CategoryHint) => void;
}

/** Selettore orizzontale di categorie, con icona e nome per esteso. */
export function CategoryPicker({ value, onChange }: CategoryPickerProps) {
  const t = useTranslations('report.details.category');
  return (
    <fieldset>
      <legend className="mb-2 type-title-md text-on-surface">{t('legend')}</legend>
      <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-2">
        {CATEGORY_OPTIONS.map((option) => (
          <Chip
            key={option.value}
            name="category"
            value={option.value}
            icon={option.icon}
            illustration={option.illustration}
            shape="square"
            label={t(option.value)}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="snap-start"
          />
        ))}
      </div>
    </fieldset>
  );
}
