import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormField } from './form-field';

@Component({
  imports: [FormField, ReactiveFormsModule],
  template: `
    <app-form-field #field="recruitlyField" controlId="name" label="Tên" hint="Tên hiển thị"
      [required]="true" [error]="name.invalid ? 'Cần nhập tên' : null">
      <input id="name" [formControl]="name" required [attr.aria-describedby]="field.describedBy()"
        [attr.aria-invalid]="field.invalid()" />
    </app-form-field>
    <app-form-field controlId="type" label="Loại">
      <select id="type"><option>Toàn thời gian</option></select>
    </app-form-field>
    <app-form-field controlId="summary" label="Mô tả">
      <textarea id="summary"></textarea>
    </app-form-field>
  `,
})
class FieldsHost {
  readonly name = new FormControl('', { nonNullable: true, validators: [Validators.required] });
}

describe('FormField', () => {
  it('associates label, hint and consumer validation with native controls', () => {
    const fixture = TestBed.createComponent(FieldsHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('#name')!;
    expect(input.required).toBe(true);
    expect(root.querySelector('label[for=name]')?.textContent).toContain('*');
    expect(input.getAttribute('aria-describedby')).toBe('name-hint name-error');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(root.querySelector('#name-error')?.textContent).toBe('Cần nhập tên');
    expect(root.querySelector('label[for=type] + .field-control select')).not.toBeNull();
    expect(root.querySelector('label[for=summary] + .field-control textarea')).not.toBeNull();

    input.value = 'Quốc';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.name.value).toBe('Quốc');
    expect(input.getAttribute('aria-invalid')).toBe('false');
    expect(input.getAttribute('aria-describedby')).toBe('name-hint');
    expect(root.querySelector('#name-error')).toBeNull();
  });
});
