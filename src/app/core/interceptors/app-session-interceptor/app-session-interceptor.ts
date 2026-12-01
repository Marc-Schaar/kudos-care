import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, tap, throwError } from 'rxjs';

import { isApiRequest } from '../api-request';
import { IS_NATIVE_APP } from '../../native/native';
import {
  APP_CLIENT_HEADER,
  APP_SESSION_HEADER,
  readAppSession,
  storeAppSession,
} from '../../native/app-session';

/**
 * Store-App: Anmeldung über den Session-Header statt Cookie (Backend `app_auth/app_session.py`).
 * Schickt den gespeicherten Schlüssel mit und übernimmt den aus jeder Antwort — er wechselt
 * bei der Anmeldung, leer heißt abgemeldet. Im Browser tut der Interceptor nichts.
 */
export const appSessionInterceptor: HttpInterceptorFn = (req, next) => {
  if (!inject(IS_NATIVE_APP) || !isApiRequest(req.url)) return next(req);

  const sent = req.clone({
    withCredentials: false,
    headers: req.headers.set(APP_CLIENT_HEADER, 'app').set(APP_SESSION_HEADER, readAppSession()),
  });
  const remember = (headers: { get(name: string): string | null } | undefined) => {
    const value = headers?.get(APP_SESSION_HEADER);
    if (value !== null && value !== undefined) storeAppSession(value);
  };
  return next(sent).pipe(
    tap((event) => {
      if (event instanceof HttpResponse) remember(event.headers);
    }),
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse) remember(err.headers);
      return throwError(() => err);
    }),
  );
};
