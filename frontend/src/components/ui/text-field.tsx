import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  /** Testo accanto all'etichetta per i campi non obbligatori, es. "facoltativo". */
  optionalLabel?: string;
}

const CONTROL =
  'w-full rounded-md border-2 bg-surface-container-lowest px-4 py-3 type-body-lg text-on-surface ' +
  'placeholder:text-on-surface-variant focus-visible:border-primary disabled:opacity-60';

function Shell({
  id,
  label,
  hint,
  error,
  optionalLabel,
  children,
}: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block type-title-md text-on-surface">
        {label}
        {optionalLabel ? (
          <span className="ml-2 type-body-md font-normal text-on-surface-variant">
            ({optionalLabel})
          </span>
        ) : null}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 type-body-md text-on-surface-variant">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1 type-body-md text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, hint?: string, error?: string) {
  const ids = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement>, FieldProps {}

export function TextField({
  label,
  hint,
  error,
  optionalLabel,
  className,
  id,
  ...input
}: TextFieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <Shell id={fieldId} label={label} hint={hint} error={error} optionalLabel={optionalLabel}>
      <input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, error)}
        className={cn(CONTROL, 'min-h-14', error ? 'border-error' : 'border-outline', className)}
        {...input}
      />
    </Shell>
  );
}

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, FieldProps {}

export function TextArea({
  label,
  hint,
  error,
  optionalLabel,
  className,
  id,
  rows = 4,
  ...input
}: TextAreaProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <Shell id={fieldId} label={label} hint={hint} error={error} optionalLabel={optionalLabel}>
      <textarea
        id={fieldId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, error)}
        className={cn(CONTROL, 'resize-y', error ? 'border-error' : 'border-outline', className)}
        {...input}
      />
    </Shell>
  );
}
