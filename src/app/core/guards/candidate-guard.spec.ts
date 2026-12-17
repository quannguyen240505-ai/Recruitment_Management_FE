import { routes } from '../../app.routes';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../services/auth';
import { candidateGuard } from './candidate-guard';

describe('candidateGuard - SCRUM-163', () => {
  const auth = { hasAccessToken: vi.fn(), getCurrentRole: vi.fn() };
  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: Auth, useValue: auth }] });
  });
  function check() {
    return TestBed.runInInjectionContext(() => candidateGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));
  }
  it('redirects guest to login', () => {
    auth.hasAccessToken.mockReturnValue(false);
    expect(TestBed.inject(Router).serializeUrl(check() as UrlTree)).toBe('/login');
    expect(auth.getCurrentRole).not.toHaveBeenCalled();
  });
  it('allows candidate', () => {
    auth.hasAccessToken.mockReturnValue(true);
    auth.getCurrentRole.mockReturnValue('CANDIDATE');
    expect(check()).toBe(true);
  });
  it.each(['RECRUITER', 'ADMIN', null])('redirects non-candidate role %s', role => {
    auth.hasAccessToken.mockReturnValue(true);
    auth.getCurrentRole.mockReturnValue(role);
    expect(TestBed.inject(Router).serializeUrl(check() as UrlTree)).toBe('/dashboard');
  });
});


describe('Candidate CV route - SCRUM-170', () => {
  it('uses the shared candidate guard on CV, profile and favorites routes', () => {
    for (const path of ['candidate/cvs', 'candidate/profile', 'candidate/favorites']) {
      expect(routes.find(r => r.path === path)?.canActivate).toContain(candidateGuard);
    }
  });
});


describe('Candidate Application routes - SCRUM-182', () => {
  it.each(['candidate/applications', 'candidate/applications/:applicationId'])('protects %s', path => {
    const route = routes.find(r => r.path === path);
    expect(route).toBeDefined();
    expect(route?.loadComponent).toBeDefined();
    expect(route?.canActivate).toContain(candidateGuard);
  });
});
