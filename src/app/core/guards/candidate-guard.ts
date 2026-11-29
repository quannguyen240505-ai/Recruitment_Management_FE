
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { Auth } from '../services/auth';

// SCRUM-182: Chỉ Candidate được truy cập
export const candidateGuard: CanActivateFn = () => {
    const auth = inject(Auth);
    const router = inject(Router);

    // Chưa đăng nhập -> Login
    if (!auth.hasAccessToken()) {
        return router.createUrlTree(['/login']);
    }

    // Không phải Candidate -> Dashboard
    if (auth.getCurrentRole() !== 'CANDIDATE') {
        return router.createUrlTree(['/dashboard']);
    }

    return true;
};
