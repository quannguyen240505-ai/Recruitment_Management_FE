import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../services/auth';

export const candidateGuard: CanActivateFn = () => {
  const auth = inject(Auth);
  const router = inject(Router);
  if (!auth.hasAccessToken()) return router.createUrlTree(['/login']);
  return auth.getCurrentRole() === 'CANDIDATE' ? true : router.createUrlTree(['/dashboard']);
};
