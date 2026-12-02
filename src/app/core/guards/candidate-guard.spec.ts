import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter
} from '@angular/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../services/auth';
import { candidateGuard } from './candidate-guard';
import { routes } from '../../app.routes';

describe('candidateGuard - SCRUM-163 / SCRUM-182', () => {
  const auth = {
    hasAccessToken: vi.fn(),
    getCurrentRole: vi.fn()
  };

  beforeEach(() => {
    vi.resetAllMocks();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: auth }
      ]
    });
  });

  function check() {
    return TestBed.runInInjectionContext(() =>
      candidateGuard(
        {} as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot
      )
    );
  }

  it('redirects guest to login', () => {
    auth.hasAccessToken.mockReturnValue(false);

    expect(
      TestBed.inject(Router).serializeUrl(check() as UrlTree)
    ).toBe('/login');

    expect(auth.getCurrentRole).not.toHaveBeenCalled();
  });

  it('allows candidate', () => {
    auth.hasAccessToken.mockReturnValue(true);
    auth.getCurrentRole.mockReturnValue('CANDIDATE');

    expect(check()).toBe(true);
  });

  it.each(['RECRUITER', 'ADMIN', null])(
    'redirects non-candidate role %s',
    role => {
      auth.hasAccessToken.mockReturnValue(true);
      auth.getCurrentRole.mockReturnValue(role);

      expect(
        TestBed.inject(Router).serializeUrl(check() as UrlTree)
      ).toBe('/dashboard');
    }
  );

  it('should protect My Applications route', () => {
    const route = routes.find(
      r => r.path === 'candidate/applications'
    );

    expect(route).toBeDefined();
    expect(route?.canActivate).toContain(candidateGuard);
  });

  it('should protect Application Detail route', () => {
    const route = routes.find(
      r => r.path === 'candidate/applications/:applicationId'
    );

    expect(route).toBeDefined();
    expect(route?.canActivate).toContain(candidateGuard);
  });
});