import { HttpInterceptorFn } from '@angular/common/http';

import { LANGUAGE } from '../../i18n/language';
import { isApiRequest } from '../api-request';

/**
 * Session-Cookie und Sprache nur an die eigene API, siehe `isApiRequest`. `Accept-Language` darf
 * eine Seite ohne Preflight setzen, sonst schickte der Browser die Sprache des Geräts und nicht die
 * hier gewählte.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req.url)) return next(req);
  return next(req.clone({ withCredentials: true, setHeaders: { 'Accept-Language': LANGUAGE } }));
};
