'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, buttonStyles } from '@/components/ui/button';
import { useAuthUser } from '@/features/auth/useAuthUser';
import { Link, useRouter } from '@/i18n/navigation';
import { browserReportsApi, isApiError, type Report, type ReportStatus } from '@/lib/api';
import { isMunicipality } from '@/lib/auth/roles';
import { cn } from '@/lib/cn';
import { availableActions, type ActionName } from './actions';

const CALLS: Record<ActionName, (id: string) => Promise<Report>> = {
  confirm: (id) => browserReportsApi.confirm(id),
  takeCharge: (id) => browserReportsApi.takeCharge(id),
  close: (id) => browserReportsApi.close(id),
};

const ICONS = { confirm: 'check_circle', takeCharge: 'volunteer_activism', close: 'task_alt' } as const;

export function ReportActions({ reportId, status }: { reportId: string; status: ReportStatus }) {
  const t = useTranslations('reportDetail.actions');
  const router = useRouter();
  const user = useAuthUser();
  const [busy, setBusy] = useState<ActionName | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error' | 'signin'; text: string } | null>(
    null,
  );

  const actions = availableActions(status, user ? isMunicipality(user.roles) : false);
  if (actions.length === 0) return null;

  if (!user) {
    return (
      <div className="flex flex-col gap-2">
        <p className="type-body-lg text-on-surface-variant">{t('signInHint')}</p>
        <Link
          href={{ pathname: '/accedi', query: { returnTo: `/segnalazioni/${reportId}` } }}
          className={buttonStyles({ size: 'lg', fullWidth: true })}
        >
          {t('signIn')}
        </Link>
      </div>
    );
  }

  async function run(action: ActionName) {
    setBusy(action);
    setMessage(null);
    try {
      await CALLS[action](reportId);
      setMessage({ kind: 'ok', text: t(`done.${action}`) });
      router.refresh(); // ricarica la pagina del server con lo stato nuovo
    } catch (error) {
      if (isApiError(error) && error.isUnauthorized) {
        setMessage({ kind: 'signin', text: t('sessionExpired') });
      } else {
        // I messaggi del backend sono già in italiano e senza dettagli interni.
        setMessage({
          kind: 'error',
          text: isApiError(error) && error.status !== 0 ? error.message : t('error'),
        });
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {actions.map((action, index) => (
        <Button
          key={action}
          size="lg"
          fullWidth
          variant={index === 0 ? 'primary' : 'tonal'}
          icon={ICONS[action]}
          loading={busy === action}
          disabled={busy !== null}
          onClick={() => run(action)}
        >
          {t(action)}
        </Button>
      ))}
      {message ? (
        <p
          role={message.kind === 'ok' ? 'status' : 'alert'}
          className={cn(
            'type-body-lg',
            message.kind === 'ok' ? 'text-primary' : 'text-error',
          )}
        >
          {message.text}
        </p>
      ) : null}
      {message?.kind === 'signin' ? (
        <Link
          href={{ pathname: '/accedi', query: { returnTo: `/segnalazioni/${reportId}` } }}
          className={buttonStyles({ variant: 'secondary', size: 'lg' })}
        >
          {t('signIn')}
        </Link>
      ) : null}
    </div>
  );
}
