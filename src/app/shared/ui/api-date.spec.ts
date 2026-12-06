import { formatDate } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { ApiDate } from './api-date';

describe('ApiDate', () => {
  function pipe(): ApiDate {
    return TestBed.runInInjectionContext(() => new ApiDate());
  }

  it('treats zone-less API timestamps as UTC and preserves explicit offsets', () => {
    const format = 'yyyy-MM-dd HH:mm';
    const expected = formatDate('2026-12-29T23:45:00Z', format, 'en-US');
    expect(pipe().transform('2026-12-29T23:45:00', format)).toBe(expected);
    expect(pipe().transform('2026-12-30T06:45:00+07:00', format)).toBe(expected);
  });

  it('keeps UTC deadline and date-only values on their calendar day', () => {
    expect(pipe().transform('2026-12-30T00:00:00Z', 'dd/MM/yyyy', 'calendar')).toBe('30/12/2026');
    expect(pipe().transform('2026-12-30', 'dd/MM/yyyy', 'calendar')).toBe('30/12/2026');
    expect(pipe().transform(null, 'dd/MM/yyyy')).toBeNull();
  });
});
