'use client';

import { useTranslations } from 'next-intl';
import { Chip } from '@/components/ui/chip';
import { SEVERITIES, type Severity } from '@/lib/api/schemas';

export interface SeverityPickerProps {
  value: Severity;
  onChange: (value: Severity) => void;
}

/** Gravità segmentata: Bassa / Media / Critica. */
export function SeverityPicker({ value, onChange }: SeverityPickerProps) {
  const t = useTranslations('report.details.severity');
  return (
    <fieldset>
      <legend className="mb-2 type-title-md text-on-surface">{t('legend')}</legend>
      <div className="glass-1 flex gap-1 rounded-sm p-1">
        {SEVERITIES.map((severity) => (
          <Chip
            key={severity}
            variant="segment"
            shape="square"
            name="severity"
            value={severity}
            label={t(severity)}
            checked={value === severity}
            onChange={() => onChange(severity)}
          />
        ))}
      </div>
    </fieldset>
  );
}
