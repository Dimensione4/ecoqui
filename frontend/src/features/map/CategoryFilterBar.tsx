'use client';

import { useTranslations } from 'next-intl';
import { Chip } from '@/components/ui/chip';
import { countByCategory, type CategoryFilter } from './reports-view';
import type { Report } from '@/lib/api/schemas';

export interface CategoryFilterBarProps {
  reports: readonly Report[];
  value: CategoryFilter;
  onChange: (value: CategoryFilter) => void;
}

/** Filtri per tipo di rifiuto, con i conteggi veri delle segnalazioni caricate. */
export function CategoryFilterBar({ reports, value, onChange }: CategoryFilterBarProps) {
  const t = useTranslations();
  if (reports.length === 0) return null;
  const counts = countByCategory(reports);
  return (
    <fieldset className="glass-2 flex max-w-full gap-1 overflow-x-auto rounded-full p-1">
      <legend className="sr-only">{t('map.filters.label')}</legend>
      <Chip
        variant="segment"
        name="map-category"
        value="all"
        className="flex-none"
        label={t('map.filters.all', { count: reports.length })}
        checked={value === 'all'}
        onChange={() => onChange('all')}
      />
      {counts.map(([category, count]) => (
        <Chip
          key={category}
          variant="segment"
          name="map-category"
          value={category}
          className="flex-none"
          label={`${t(`categories.${category}`)} (${count})`}
          checked={value === category}
          onChange={() => onChange(category)}
        />
      ))}
    </fieldset>
  );
}
