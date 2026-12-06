import { DatePipe } from '@angular/common';
import { LOCALE_ID, Pipe, inject } from '@angular/core';

@Pipe({ name: 'apiDate' })
export class ApiDate {
  private readonly date = new DatePipe(inject(LOCALE_ID));

  transform(value: string | null | undefined, format: string, kind: 'instant' | 'calendar' = 'instant'): string | null {
    if (!value) return null;
    if (kind === 'calendar') return this.date.transform(value.slice(0, 10) + 'T00:00:00Z', format, 'UTC');
    // SQL datetime2 can round-trip UTC DateTime values without a zone suffix.
    const isoWithoutZone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;
    return this.date.transform(isoWithoutZone.test(value) ? value + 'Z' : value, format);
  }
}
