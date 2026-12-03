import { avatarByKey } from '@/features/profile-avatar/avatars';
import type { Reporter } from '@/lib/api/schemas';
import { cn } from '@/lib/cn';
import { formatRelativeTime, nowMs } from '@/lib/relative-time';

export interface ReporterSignatureProps {
  reporter: Reporter;
  submittedAt: string;
  /** Testo che precede il nome, già tradotto ("Segnalato da"). */
  prefix: string;
  locale?: string;
  /** Piccola (righe di elenco) o normale (intestazioni). */
  size?: 'sm' | 'md';
  /** `span` dentro i link e i testi in linea. */
  as?: 'p' | 'span';
  className?: string;
}

/**
 * Firma pubblica della segnalazione: "Segnalato da <avatar> Nome · 2 ore fa".
 * Senza hook, così vale sia nei componenti client sia nelle pagine server.
 */
export function ReporterSignature({
  reporter,
  submittedAt,
  prefix,
  locale = 'it',
  size = 'md',
  as: Tag = 'p',
  className,
}: ReporterSignatureProps) {
  const when = formatRelativeTime(submittedAt, nowMs(), { locale });
  const box = size === 'sm' ? 'size-6' : 'size-8';
  return (
    <Tag
      className={cn(
        'flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-on-surface-variant',
        size === 'sm' ? 'type-body-md' : 'type-body-lg',
        className,
      )}
    >
      <span>{prefix}</span>
      {/* eslint-disable-next-line @next/next/no-img-element -- avatar 3D statico in /public */}
      <img
        src={avatarByKey(reporter.avatar).srcSmall}
        alt=""
        width={64}
        height={64}
        decoding="async"
        className={cn(box, 'shrink-0 rounded-full bg-surface-container-high object-cover')}
      />
      <span className="min-w-0 truncate font-medium text-on-surface">{reporter.display_name}</span>
      <span aria-hidden="true">·</span>
      <time dateTime={submittedAt}>{when}</time>
    </Tag>
  );
}
