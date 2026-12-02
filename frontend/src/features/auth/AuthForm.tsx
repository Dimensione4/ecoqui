'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button, buttonStyles } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { TextField } from '@/components/ui/text-field';
import { Link } from '@/i18n/navigation';
import {
  MIN_PASSWORD_LENGTH,
  validateAuth,
  type AuthErrorCode,
  type AuthField,
  type AuthMode,
} from './validate';

/**
 * Toggle a pillola Accedi | Registrati + card in vetro con il form.
 * L'autenticazione lato server non esiste ancora: il form valida e avvisa che sarà attiva a breve.
 */
export function AuthForm() {
  const t = useTranslations('auth');
  const [mode, setMode] = useState<AuthMode>('login');
  const [errors, setErrors] = useState<Partial<Record<AuthField, AuthErrorCode>>>({});
  const [submitted, setSubmitted] = useState(false);

  function switchMode(next: AuthMode) {
    setMode(next);
    setErrors({});
    setSubmitted(false);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (key: string) =>
      typeof data.get(key) === 'string' ? (data.get(key) as string) : '';
    const found = validateAuth(mode, {
      name: text('name'),
      email: text('email'),
      password: text('password'),
    });
    setErrors(found);
    setSubmitted(Object.keys(found).length === 0);
  }

  const error = (field: AuthField) => {
    const code = errors[field];
    return code ? t(`errors.${code}`) : undefined;
  };
  const isRegister = mode === 'register';

  return (
    <div className="flex w-full flex-col gap-6">
      <fieldset className="glass-1 flex gap-1 rounded-full p-1">
        <legend className="sr-only">{t('tabsLabel')}</legend>
        <Chip
          variant="segment"
          name="auth-mode"
          value="login"
          label={t('login')}
          checked={!isRegister}
          onChange={() => switchMode('login')}
        />
        <Chip
          variant="segment"
          name="auth-mode"
          value="register"
          label={t('register')}
          checked={isRegister}
          onChange={() => switchMode('register')}
        />
      </fieldset>

      <Card level={2} className="p-6">
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5" key={mode}>
          {isRegister ? (
            <TextField
              label={t('fields.name')}
              name="name"
              autoComplete="name"
              error={error('name')}
            />
          ) : null}
          <TextField
            label={t('fields.email')}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            error={error('email')}
          />
          <TextField
            label={t('fields.password')}
            name="password"
            type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            hint={isRegister ? t('fields.passwordHint', { min: MIN_PASSWORD_LENGTH }) : undefined}
            error={error('password')}
          />
          {submitted ? (
            <p
              role="status"
              className="rounded-md bg-brand-mint-wash p-3 type-body-lg text-primary"
            >
              {t('notAvailable')}
            </p>
          ) : null}
          <Button type="submit" size="lg" fullWidth>
            {isRegister ? t('submitRegister') : t('submitLogin')}
          </Button>
        </form>
      </Card>

      <Link href="/segnala" className={buttonStyles({ variant: 'ghost', fullWidth: true })}>
        {t('reportWithoutAccount')}
      </Link>
    </div>
  );
}
