import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ForgotPassword } from './forgot-password';
import { Auth } from '../../../core/services/auth';

describe('ForgotPassword', () => {
  let component: ForgotPassword;

  const authMock = {
    isAuthenticated: () => false,
    forgotPassword: vi.fn()
  };

  beforeEach(async () => {
    vi.resetAllMocks();

    await TestBed.configureTestingModule({
      imports: [ForgotPassword],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: authMock }
      ]
    }).compileComponents();

    component =
      TestBed.createComponent(ForgotPassword).componentInstance;
  });

  it('should create component', () => {
    expect(component).toBeTruthy();
  });

  it('should reject empty email', () => {
    component.submit();

    expect(authMock.forgotPassword).not.toHaveBeenCalled();
  });

  it('should reject invalid email', () => {
    component.form.setValue({ email: 'invalid-email' });
    component.submit();

    expect(authMock.forgotPassword).not.toHaveBeenCalled();
  });

  it('should submit valid email successfully', () => {
    authMock.forgotPassword.mockReturnValue(
      of({ message: 'Accepted' })
    );

    component.form.setValue({
      email: 'candidate@example.com'
    });

    component.submit();

    expect(authMock.forgotPassword).toHaveBeenCalledWith({
      email: 'candidate@example.com'
    });

    expect(component.isSuccess()).toBe(true);
    expect(component.submittedEmail())
      .toBe('candidate@example.com');
    expect(component.isLoading()).toBe(false);
  });

  it.each([400, 429, 503, 500, 0])(
    'should handle API error %s',
    (status) => {
      authMock.forgotPassword.mockReturnValue(
        throwError(() => ({ status }))
      );

      component.form.setValue({
        email: 'candidate@example.com'
      });

      component.submit();

      expect(component.errorMessage()).toBeTruthy();
      expect(component.isSuccess()).toBe(false);
      expect(component.isLoading()).toBe(false);
    }
  );

  it('should prevent duplicate requests while loading', () => {
    const response = new Subject<{ message: string }>();

    authMock.forgotPassword.mockReturnValue(response);

    component.form.setValue({
      email: 'candidate@example.com'
    });

    component.submit();
    component.submit();

    expect(component.isLoading()).toBe(true);
    expect(authMock.forgotPassword).toHaveBeenCalledTimes(1);

    response.next({ message: 'Accepted' });
    response.complete();

    expect(component.isLoading()).toBe(false);
  });

  it('should allow resend only after 60 seconds and keep the submitted email', () => {
    vi.useFakeTimers();
    try {
      authMock.forgotPassword.mockReturnValue(of({ message: 'Accepted' }));
      component.form.setValue({ email: 'candidate@example.com' });
      component.submit();
      expect(component.cooldownSeconds()).toBe(60);
      component.resend();
      expect(authMock.forgotPassword).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(59_000);
      expect(component.cooldownSeconds()).toBe(1);
      component.resend();
      expect(authMock.forgotPassword).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(1000);
      expect(component.cooldownSeconds()).toBe(0);
      component.form.setValue({ email: 'other@example.com' });
      component.resend();
      expect(authMock.forgotPassword).toHaveBeenCalledTimes(2);
      expect(authMock.forgotPassword).toHaveBeenLastCalledWith({ email: 'candidate@example.com' });
      expect(component.cooldownSeconds()).toBe(60);
      vi.advanceTimersByTime(60_000);
    } finally {
      vi.useRealTimers();
    }
  });

  it('should enforce cooldown after HTTP 429 without exposing account existence', () => {
    authMock.forgotPassword.mockReturnValue(throwError(() => ({ status: 429 })));
    component.form.setValue({ email: 'candidate@example.com' });
    component.submit();
    expect(component.cooldownSeconds()).toBe(60);
    expect(component.errorMessage()).toBeTruthy();
    expect(component.isSuccess()).toBe(false);
    component.submit();
    expect(authMock.forgotPassword).toHaveBeenCalledTimes(1);
  });

  it('should keep the accepted screen and show an error if resend fails', () => {
    vi.useFakeTimers();
    try {
      authMock.forgotPassword.mockReturnValueOnce(of({ message: 'Accepted' }))
        .mockReturnValueOnce(throwError(() => ({ status: 503 })));
      component.form.setValue({ email: 'candidate@example.com' });
      component.submit();
      vi.advanceTimersByTime(60_000);
      component.resend();
      expect(component.isSuccess()).toBe(true);
      expect(component.errorMessage()).toBeTruthy();
      expect(component.isLoading()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('should unsubscribe from a pending request when destroyed', () => {
    const fixture = TestBed.createComponent(ForgotPassword);
    const response = new Subject<{ message: string }>();
    authMock.forgotPassword.mockReturnValue(response);
    const instance = fixture.componentInstance;
    instance.form.setValue({ email: 'candidate@example.com' });
    instance.submit();
    fixture.destroy();
    response.next({ message: 'Accepted' });
    response.complete();
    expect(instance.isSuccess()).toBe(false);
  });
});
