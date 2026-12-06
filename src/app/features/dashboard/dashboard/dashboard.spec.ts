import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Dashboard } from './dashboard';
import { Auth } from '../../../core/services/auth';

describe('Dashboard - SCRUM-154', () => {
    let fixture: ComponentFixture<Dashboard>;
    let router: Router;

    const authMock = {
        logout: vi.fn(),
        hasAccessToken: vi.fn(),
        getCurrentRole: vi.fn(),
        getDisplayName: vi.fn(),
        isAuthenticated: (): boolean => authMock.hasAccessToken(),
        currentRole: (): string | null => authMock.getCurrentRole(),
    };

    beforeEach(async () => {
        vi.resetAllMocks();

        authMock.hasAccessToken.mockReturnValue(true);
        authMock.getCurrentRole.mockReturnValue('CANDIDATE');
        authMock.getDisplayName.mockReturnValue('');

        await TestBed.configureTestingModule({
            imports: [Dashboard],
            providers: [
                provideRouter([]),
                { provide: Auth, useValue: authMock }
            ]
        }).compileComponents();

        router = TestBed.inject(Router);
        fixture = TestBed.createComponent(Dashboard);
    });

    it('should create dashboard', () => {
        fixture.detectChanges();

        expect(fixture.componentInstance).toBeTruthy();
    });

    it('should logout through the shared header and navigate to login', async () => {
        const navigateSpy = vi
            .spyOn(router, 'navigateByUrl')
            .mockResolvedValue(true);

        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        root.querySelector<HTMLButtonElement>('.account > button')!.click();
        fixture.detectChanges();
        root.querySelector<HTMLButtonElement>('#recruitly-account button')!.click();
        await fixture.whenStable();

        expect(authMock.logout).toHaveBeenCalledOnce();
        expect(navigateSpy)
            .toHaveBeenCalledWith('/login');
    });

    it('hides Recruiter menu for Candidate', () => {
        fixture.detectChanges();

        const content = fixture.nativeElement.textContent;

        expect(content)
            .not.toContain('Quản lý tin tuyển dụng');

        expect(content)
            .not.toContain('Tạo tin tuyển dụng');
    });

    it('shows Recruiter menu for Recruiter', () => {
        authMock.getCurrentRole.mockReturnValue('RECRUITER');

        fixture.detectChanges();

        const content = fixture.nativeElement.textContent;

        expect(content)
            .toContain('Quản lý tin tuyển dụng');

        expect(content)
            .toContain('Tạo tin tuyển dụng');
    });

    it('hides Recruiter menu when unauthenticated', () => {
        authMock.hasAccessToken.mockReturnValue(false);

        fixture.detectChanges();

        const content = fixture.nativeElement.textContent;

        expect(content)
            .not.toContain('Quản lý tin tuyển dụng');

        expect(content)
            .not.toContain('Tạo tin tuyển dụng');
    });

    it('shows the current profile display name', () => {
        authMock.getDisplayName.mockReturnValue('Updated Candidate');
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('Updated Candidate');
    });

    it('keeps all Candidate modules visible including My Applications', () => {
        fixture.detectChanges();
        const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a'))
            .map(a => a.getAttribute('href'));
        for (const path of ['/candidate/profile', '/candidate/cvs', '/candidate/favorites', '/candidate/applications']) {
            expect(links).toContain(path);
        }
    });

    it.each(['RECRUITER', 'GUEST'])('hides Candidate modules for %s', role => {
        authMock.hasAccessToken.mockReturnValue(role !== 'GUEST');
        authMock.getCurrentRole.mockReturnValue(role === 'GUEST' ? null : role);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        for (const path of ['/candidate/profile', '/candidate/cvs', '/candidate/favorites', '/candidate/applications']) {
            expect(el.querySelector(`a[href="${path}"]`)).toBeNull();
        }
    });
});
