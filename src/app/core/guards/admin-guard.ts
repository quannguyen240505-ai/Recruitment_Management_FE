import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../services/auth';

export const adminGuard: CanActivateFn = () =>
  inject(Auth).getCurrentRole() === 'ADMIN' || inject(Router).createUrlTree(['/dashboard']);
