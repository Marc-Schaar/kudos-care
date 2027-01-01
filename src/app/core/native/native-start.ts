import { inject } from '@angular/core';
import { Router } from '@angular/router';

import { NavigationService } from '../../shared/services/navigation-service/navigation-service';
import { readAppSession } from './app-session';
import { IS_NATIVE_APP } from './native';

/**
 * Die Store-App beginnt nicht mit der Werbeseite: angemeldet auf der Startseite, sonst dort, wo man
 * sich anmeldet oder ohne Konto losfährt. Im Browser bleibt `/` die Landing-Page.
 */
export const nativeStart = () => {
  if (!inject(IS_NATIVE_APP)) return true;
  const { to } = inject(NavigationService);
  return inject(Router).createUrlTree(readAppSession() ? to.dashboard() : to.login());
};
