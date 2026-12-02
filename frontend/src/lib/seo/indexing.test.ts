import { describe, expect, it } from 'vitest';
import { REPORT_STATUSES } from '@/lib/api/schemas';
import { isIndexableStatus } from './indexing';

describe('indicizzazione delle segnalazioni', () => {
  it('indicizza solo gli stati già moderati', () => {
    const indexable = REPORT_STATUSES.filter(isIndexableStatus);
    expect(indexable).toEqual(['verified', 'in_progress', 'cleaned', 'closed']);
  });

  it('non indicizza segnalazioni appena inviate o respinte', () => {
    expect(isIndexableStatus('submitted')).toBe(false);
    expect(isIndexableStatus('rejected')).toBe(false);
  });
});
