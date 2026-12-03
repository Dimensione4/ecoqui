'use client';

import { useTranslations } from 'next-intl';
import { useState, type ChangeEvent } from 'react';
import { buttonStyles, type ButtonVariant } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Icon3D, type Icon3DName } from '@/components/ui/icon3d';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/cn';
import { compressImage } from './compress-image';
import { MAX_PHOTOS, type PhotoItem } from './model';

export function revokePhotos(photos: readonly PhotoItem[]) {
  for (const photo of photos) URL.revokeObjectURL(photo.previewUrl);
}

export interface CameraCaptureProps {
  photos: readonly PhotoItem[];
  onChange: (photos: PhotoItem[]) => void;
  max?: number;
  /** "full": passo Foto. "compact": scheda foto del passo Dettagli ("Rifai foto" / "Aggiungi (+)"). */
  variant?: 'full' | 'compact';
}

type PickMode = 'add' | 'replace';

const FOCUS_WITHIN =
  'relative cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-tertiary-container';

/**
 * Scatto/scelta delle foto: <input type="file" capture="environment"> (apre la fotocamera posteriore sui telefoni),
 * anteprima e compressione sul dispositivo (max 2048 px, WebP) prima dell'upload.
 */
export function CameraCapture({
  photos,
  onChange,
  max = MAX_PHOTOS,
  variant = 'full',
}: CameraCaptureProps) {
  const t = useTranslations('report');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'readError' | 'limit' | null>(null);

  async function handleFiles(files: File[], mode: PickMode) {
    if (files.length === 0) return;
    setError(null);
    const room = mode === 'replace' ? max : max - photos.length;
    const accepted = files.slice(0, Math.max(room, 0));
    if (accepted.length < files.length) setError('limit');
    if (accepted.length === 0) return;

    setBusy(true);
    try {
      const processed: PhotoItem[] = [];
      for (const file of accepted) {
        const compressed = await compressImage(file);
        processed.push({
          id: crypto.randomUUID(),
          file: compressed,
          previewUrl: URL.createObjectURL(compressed),
        });
      }
      if (mode === 'replace') {
        revokePhotos(photos);
        onChange(processed);
      } else {
        onChange([...photos, ...processed]);
      }
    } catch {
      setError('readError');
    } finally {
      setBusy(false);
    }
  }

  function onInput(mode: PickMode) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files ?? []);
      event.target.value = ''; // permette di scegliere di nuovo lo stesso file
      void handleFiles(files, mode);
    };
  }

  function remove(id: string) {
    const removed = photos.find((p) => p.id === id);
    if (removed) revokePhotos([removed]);
    onChange(photos.filter((p) => p.id !== id));
    setError(null);
  }

  const full = variant === 'full';
  const canAdd = photos.length < max && !busy;

  return (
    <div className="flex flex-col gap-4">
      {photos.length > 0 ? (
        <ul className={cn('grid gap-2', full ? 'grid-cols-2' : 'grid-cols-3')}>
          {photos.map((photo, index) => (
            <li key={photo.id} className="relative overflow-hidden rounded-sm bg-surface-container">
              {/* eslint-disable-next-line @next/next/no-img-element -- anteprima locale (blob:) */}
              <img
                src={photo.previewUrl}
                alt={t('photo.alt', { index: index + 1 })}
                className="aspect-square w-full object-cover"
              />
              <IconButton
                icon="close"
                label={t('photo.remove', { index: index + 1 })}
                variant="glass"
                onClick={() => remove(photo.id)}
                className="absolute top-1 right-1"
              />
            </li>
          ))}
        </ul>
      ) : full ? (
        <div className="glass-1 flex flex-col items-center gap-2 rounded-sm border-2 border-dashed border-outline-variant p-8 text-center">
          <Icon3D name="camera" size={80} priority />
          <p className="type-body-lg text-on-surface-variant">{t('photo.empty')}</p>
        </div>
      ) : null}

      <div className={cn('flex gap-3', full ? 'flex-col' : 'flex-row flex-wrap')}>
        {full ? (
          <>
            <PickTile
              variant="primary"
              illustration="camera"
              label={t('photo.take')}
              disabled={!canAdd}
              onChange={onInput('add')}
              capture
            />
            <PickTile
              variant="secondary"
              illustration="gallery"
              label={t('photo.gallery')}
              disabled={!canAdd}
              onChange={onInput('add')}
              multiple
            />
          </>
        ) : (
          <>
            <label
              className={cn(
                buttonStyles({ variant: 'secondary', shape: 'square' }),
                FOCUS_WITHIN,
                busy && 'opacity-60',
              )}
            >
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                disabled={busy}
                onChange={onInput('replace')}
              />
              <Icon name="replay" />
              {t('details.photoCard.retake')}
            </label>
            <label
              className={cn(
                buttonStyles({ variant: 'tonal', shape: 'square' }),
                FOCUS_WITHIN,
                !canAdd && 'opacity-60',
              )}
            >
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                disabled={!canAdd}
                onChange={onInput('add')}
              />
              {t('details.photoCard.add')}
            </label>
          </>
        )}
      </div>

      {busy ? (
        <p role="status" className="type-body-lg text-primary">
          {t('photo.processing')}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="type-body-lg text-error">
          {error === 'limit' ? t('photo.limit', { max }) : t('photo.readError')}
        </p>
      ) : null}
    </div>
  );
}

interface PickTileProps {
  variant: Extract<ButtonVariant, 'primary' | 'secondary'>;
  illustration: Icon3DName;
  label: string;
  disabled: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  /** Apre direttamente la fotocamera posteriore sui telefoni. */
  capture?: boolean;
  multiple?: boolean;
}

/**
 * Pulsanti "Scatta una foto" / "Scegli dalla galleria": contenuto centrato, come i bottoni normali.
 * I due pulsanti hanno stessa altezza, stessa larghezza, stesso bordo (2 px, trasparente nel primario)
 * e lo stesso gruppo icona + etichetta: tessera bianca 40 px con l'illustrazione a 32 px, distanza 12 px,
 * tutto centrato in verticale sulla stessa linea.
 */
function PickTile({ variant, illustration, label, disabled, onChange, capture, multiple }: PickTileProps) {
  return (
    <label
      className={cn(
        buttonStyles({ variant, size: 'lg', fullWidth: true, shape: 'square' }),
        'min-h-16! gap-3! border-2 px-4! py-3!',
        variant === 'primary' && 'border-transparent',
        FOCUS_WITHIN,
        disabled && 'opacity-60',
      )}
    >
      <input
        type="file"
        accept="image/*"
        capture={capture ? 'environment' : undefined}
        multiple={multiple}
        className="sr-only"
        disabled={disabled}
        onChange={onChange}
      />
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-xs bg-white shadow-sm"
      >
        <Icon3D name={illustration} size={32} />
      </span>
      <span className="leading-6">{label}</span>
    </label>
  );
}
