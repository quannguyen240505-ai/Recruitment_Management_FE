import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../services/auth';
import { candidateGuard } from './candidate-guard';
import { routes } from '../../app.routes';

describe('Candidate Guard - SCRUM-170', () => {
  const auth = { hasAccessToken: vi.fn(), getCurrentRole: vi.fn() };
  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Auth, useValue: auth }]
    });
  });

  const runGuard = () => TestBed.runInInjectionContext(() =>
    candidateGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

  it('redirects guest to login', () => {
    auth.hasAccessToken.mockReturnValue(false);
    expect((runGuard() as UrlTree).toString()).toBe('/login');
  });
  it('allows Candidate', () => {
    auth.hasAccessToken.mockReturnValue(true);
    auth.getCurrentRole.mockReturnValue('CANDIDATE');
    expect(runGuard()).toBe(true);
  });
  it.each(['RECRUITER', 'ADMIN', null])('blocks role %s', role => {
    auth.hasAccessToken.mockReturnValue(true);
    auth.getCurrentRole.mockReturnValue(role);
    expect((runGuard() as UrlTree).toString()).toBe('/dashboard');
  });
  it('protects /candidate/cvs route', () => {
    const route = routes.find(r => r.path === 'candidate/cvs');
    expect(route?.canActivate).toContain(candidateGuard);
  });
});
