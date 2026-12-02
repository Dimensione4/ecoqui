/** Iniziali (al massimo due) di un nome o di un'email, in maiuscolo. "?" se non c'è nulla. */
export function initialsOf(value: string | null | undefined): string {
  const text = (value ?? '').trim();
  if (!text) return '?';
  const base = text.includes('@') ? (text.split('@')[0] ?? '') : text;
  const parts = base.split(/[\s._-]+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => [...part][0] ?? '');
  return letters.join('').toUpperCase() || '?';
}
