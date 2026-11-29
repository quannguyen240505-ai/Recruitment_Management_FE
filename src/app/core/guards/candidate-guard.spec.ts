
import { TestBed } from '@angular/core/testing';

import {
    ActivatedRouteSnapshot,
    RouterStateSnapshot,
    UrlTree,
    provideRouter
} from '@angular/router';

import {
    beforeEach,
    describe,
    expect,
    it,
    vi
} from 'vitest';

import { Auth } from '../services/auth';
import { candidateGuard } from './candidate-guard';
import { routes } from '../../app.routes';

describe('SCRUM-182: Candidate Guard', () => {

    const authMock = {
        hasAccessToken: vi.fn(),
        getCurrentRole: vi.fn()
    };

    beforeEach(() => {
        vi.resetAllMocks();

        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                { provide: Auth, useValue: authMock }
            ]
        });
    });

    // Chạy Guard trong Angular Injection Context
    const executeGuard = () =>
        TestBed.runInInjectionContext(() =>
            candidateGuard(
                {} as ActivatedRouteSnapshot,
                {} as RouterStateSnapshot
            )
        );

    // TEST 1: Guest không được truy cập
    it('should redirect Guest to login', () => {
        authMock.hasAccessToken.mockReturnValue(false);

        const result = executeGuard() as UrlTree;

        expect(result.toString()).toBe('/login');
        expect(authMock.getCurrentRole).not.toHaveBeenCalled();
    });

    // TEST 2: Candidate được phép truy cập
    it('should allow Candidate', () => {
        authMock.hasAccessToken.mockReturnValue(true);
        authMock.getCurrentRole.mockReturnValue('CANDIDATE');

        expect(executeGuard()).toBe(true);
    });

    // TEST 3: Recruiter bị chặn
    it('should block Recruiter', () => {
        authMock.hasAccessToken.mockReturnValue(true);
        authMock.getCurrentRole.mockReturnValue('RECRUITER');

        const result = executeGuard() as UrlTree;

        expect(result.toString()).toBe('/dashboard');
    });

    // TEST 4: Admin bị chặn
    it('should block Admin', () => {
        authMock.hasAccessToken.mockReturnValue(true);
        authMock.getCurrentRole.mockReturnValue('ADMIN');

        const result = executeGuard() as UrlTree;

        expect(result.toString()).toBe('/dashboard');
    });

    // TEST 5: Không xác định Role
    it('should block user with missing role', () => {
        authMock.hasAccessToken.mockReturnValue(true);
        authMock.getCurrentRole.mockReturnValue(null);

        const result = executeGuard() as UrlTree;

        expect(result.toString()).toBe('/dashboard');
    });

    // TEST 6: Route danh sách được bảo vệ
    it('should protect My Applications route', () => {
        const route = routes.find(
            r => r.path === 'candidate/applications'
        );

        expect(route).toBeDefined();
        expect(route?.canActivate).toContain(candidateGuard);
    });

    // TEST 7: Route chi tiết được bảo vệ
    it('should protect Application Detail route', () => {
        const route = routes.find(
            r => r.path ===
                'candidate/applications/:applicationId'
        );

        expect(route).toBeDefined();
        expect(route?.canActivate).toContain(candidateGuard);
    });

});
