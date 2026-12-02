export type AuthMode = 'login' | 'register';
export type AuthField = 'name' | 'email' | 'password';
export type AuthErrorCode = 'required' | 'email' | 'password';

export const MIN_PASSWORD_LENGTH = 10;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateAuth(
  mode: AuthMode,
  values: { name: string; email: string; password: string },
): Partial<Record<AuthField, AuthErrorCode>> {
  const errors: Partial<Record<AuthField, AuthErrorCode>> = {};
  if (mode === 'register' && values.name.trim() === '') errors.name = 'required';
  if (values.email.trim() === '') errors.email = 'required';
  else if (!EMAIL.test(values.email.trim())) errors.email = 'email';
  if (values.password === '') errors.password = 'required';
  else if (mode === 'register' && values.password.length < MIN_PASSWORD_LENGTH)
    errors.password = 'password';
  return errors;
}
