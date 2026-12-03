'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { DISPLAY_NAME_MAX, DISPLAY_NAME_MIN, isValidDisplayName, type PublicProfile } from '@/lib/api/profile';
import { AvatarPicker } from './AvatarPicker';
import { avatarByKey, type AvatarKey } from './avatars';
import type { ProfileSaveStatus } from './usePublicProfile';

export interface PublicProfileFormProps {
  /** Valori attuali (dal server). Il form riparte da questi quando cambiano. */
  initial: PublicProfile;
  onSave: (profile: PublicProfile) => Promise<boolean> | boolean;
  saveStatus?: ProfileSaveStatus;
}

/** Nome pubblico (firma sulle segnalazioni) + avatar 3D, con un solo pulsante "Salva". */
export function PublicProfileForm({ initial, onSave, saveStatus = 'idle' }: PublicProfileFormProps) {
  const t = useTranslations('publicProfile');
  const [name, setName] = useState(initial.display_name ?? '');
  const [avatar, setAvatar] = useState<AvatarKey>(avatarByKey(initial.avatar).key);
  const [touched, setTouched] = useState(false);

  const valid = isValidDisplayName(name);
  const saving = saveStatus === 'saving';

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!valid) return;
    await onSave({ display_name: name.trim(), avatar });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <TextField
        label={t('name.label')}
        hint={t('name.hint')}
        error={touched && !valid ? t('name.error', { min: DISPLAY_NAME_MIN, max: DISPLAY_NAME_MAX }) : undefined}
        value={name}
        maxLength={DISPLAY_NAME_MAX}
        autoComplete="nickname"
        onChange={(event) => setName(event.target.value)}
      />
      <AvatarPicker value={avatar} onChange={setAvatar} disabled={saving} />
      <div className="flex flex-col gap-2">
        <Button type="submit" size="lg" fullWidth shape="square" loading={saving} icon="check_circle">
          {saving ? t('saving') : t('save')}
        </Button>
        {saveStatus === 'saved' ? (
          <p role="status" className="type-body-lg text-primary">
            {t('saved')}
          </p>
        ) : null}
        {saveStatus === 'error' ? (
          <p role="alert" className="type-body-lg text-error">
            {t('saveError')}
          </p>
        ) : null}
      </div>
    </form>
  );
}
