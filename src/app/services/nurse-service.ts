import { HttpErrorResponse } from '@angular/common/http';
import { computed, Injectable, isDevMode, Signal, signal } from '@angular/core';
import {
  catchError,
  defer,
  delay,
  map,
  Observable,
  of,
  switchMap,
  tap,
  throwError,
  timer,
} from 'rxjs';
import { ApiError } from '../models/api-error';
import { Nurse, NurseApiResponse, SHIFTS } from '../models/nurse';
import {
  LoginCredentials,
  NurseSearchCriteria,
  RegisterNurseData,
  UpdateNurseData,
} from '../models/nurse-requests';

// ---------------------------------------------------------------------------
// Local mock configuration (FE-1). FE-2 (#18) replaces the mock with HttpClient
// calls WITHOUT changing the public method signatures.
// ---------------------------------------------------------------------------

/** Fake network latency, so screens can show a "loading" state. */
const MOCK_DELAY_MS = 300;

/**
 * DEV ONLY – remove in FE-2.
 * Put a username here (e.g. 'lferrer') to start the app with that nurse already logged in.
 * Only works in development mode. Keep it as `null` in commits.
 */
const DEV_AUTO_LOGIN_USERNAME: string | null = null;

/** Password of every sample nurse. */
const MOCK_PASSWORD = 'Password123';

/** What the fake "database" stores: the API JSON plus the password. */
type StoredNurse = NurseApiResponse & { password: string };

/** Result of a fake request: HTTP status + JSON body, like the backend would send. */
type MockResponse = { status: number; body: unknown };

/** Future login response (backend fix pending): it will include the logged nurse. */
type LoginApiResponse = { success: boolean; message: string; nurse: NurseApiResponse };

const SEED_NURSES: StoredNurse[] = [
  {
    id: 1,
    internalId: 'NUR-0001',
    firstName: 'Lucía',
    lastName: 'Ferrer Vidal',
    licenseNumber: '08-28-41237',
    username: 'lferrer',
    email: 'lucia.ferrer@nurses.example',
    shift: 'morning',
    profileImageUrl: '/images/avatars/nurse-1.svg',
    password: MOCK_PASSWORD,
  },
  {
    id: 2,
    internalId: 'NUR-0002',
    firstName: 'Marc',
    lastName: 'Roca Puig',
    licenseNumber: '08-28-39814',
    username: 'mroca',
    email: 'marc.roca@nurses.example',
    shift: 'night',
    password: MOCK_PASSWORD,
  },
  {
    id: 3,
    internalId: 'NUR-0003',
    firstName: 'Ana',
    lastName: 'Pérez Gómez',
    licenseNumber: '08-28-45120',
    username: 'aperez',
    email: 'ana.perez@nurses.example',
    shift: 'afternoon',
    profileImageUrl: '/images/avatars/nurse-2.svg',
    password: MOCK_PASSWORD,
  },
  {
    id: 4,
    internalId: 'NUR-0004',
    firstName: 'Jordi',
    lastName: 'García Soler',
    licenseNumber: '08-28-30562',
    username: 'jgarcia',
    email: 'jordi.garcia@nurses.example',
    shift: 'night',
    password: MOCK_PASSWORD,
  },
  {
    id: 5,
    internalId: 'NUR-0005',
    firstName: 'Sara',
    lastName: 'Molina Ruiz',
    licenseNumber: '08-28-47788',
    username: 'smolina',
    email: 'sara.molina@nurses.example',
    shift: 'morning',
    password: MOCK_PASSWORD,
  },
  {
    id: 6,
    internalId: 'NUR-0006',
    firstName: 'David',
    lastName: 'Torres Martín',
    licenseNumber: '08-28-42901',
    username: 'dtorres',
    email: 'david.torres@nurses.example',
    shift: 'afternoon',
    password: MOCK_PASSWORD,
  },
  {
    id: 7,
    internalId: 'NUR-0007',
    firstName: 'Marta',
    lastName: 'Sánchez López',
    licenseNumber: '08-28-48355',
    username: 'msanchez',
    email: 'marta.sanchez@nurses.example',
    shift: 'morning',
    password: MOCK_PASSWORD,
  },
];

/** Fields the client can send, with the max length of the backend entity. */
const MAX_LENGTH: Record<keyof RegisterNurseData, number> = {
  internalId: 20,
  firstName: 100,
  lastName: 100,
  licenseNumber: 20,
  username: 50,
  email: 180,
  shift: 20,
  password: 72,
};
const REGISTER_FIELDS = Object.keys(MAX_LENGTH) as (keyof RegisterNurseData)[];
const UPDATE_FIELDS = REGISTER_FIELDS.filter((field) => field !== 'internalId');
const UNIQUE_FIELDS = ['internalId', 'licenseNumber', 'username', 'email'] as const;
const NAME_PATTERN = /^[\p{L} ]+$/u;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STATUS_TEXT: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  400: 'Bad Request',
  401: 'Unauthorized',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Content',
};

@Injectable({ providedIn: 'root' })
export class NurseService {
  /** Fake database. A copy of the seed, so every service instance (and test) starts clean. */
  private nurses: StoredNurse[] = SEED_NURSES.map((nurse) => ({ ...nurse }));

  /** Session state. Writable only inside the service. */
  private readonly _currentNurse = signal<Nurse | null>(null);

  /** Logged nurse, or null. Read-only from outside: only login/logout/update/delete change it. */
  readonly currentNurse: Signal<Nurse | null> = this._currentNurse.asReadonly();

  /** true while a nurse is logged in. Recomputed automatically when currentNurse changes. */
  readonly isLogged: Signal<boolean> = computed(() => this._currentNurse() !== null);

  constructor() {
    if (DEV_AUTO_LOGIN_USERNAME && isDevMode()) {
      this.devLoginAs(DEV_AUTO_LOGIN_USERNAME);
    }
  }

  // -------------------------------------------------------------------------
  // Public API — these signatures must NOT change in FE-2.
  // -------------------------------------------------------------------------

  /** POST /nurse/new → 201 Nurse | 400 | 422 (validation and duplicates). Does not log in. */
  register(data: RegisterNurseData): Observable<Nurse> {
    return this.mockRequest('/nurse/new', () => {
      const typeErrors = this.typeErrors(data, REGISTER_FIELDS);
      if (typeErrors) {
        return { status: 422, body: { errors: typeErrors } };
      }

      const errors = this.validate(data, REGISTER_FIELDS, true);
      this.addDuplicateErrors(data, errors, null);
      if (Object.keys(errors).length > 0) {
        return { status: 422, body: { errors } };
      }

      const stored: StoredNurse = {
        id: Math.max(0, ...this.nurses.map((nurse) => nurse.id)) + 1,
        internalId: data.internalId.trim(),
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        licenseNumber: data.licenseNumber.trim(),
        username: data.username.trim(),
        email: data.email.trim(),
        shift: data.shift,
        password: data.password,
      };
      this.nurses.push(stored);
      return { status: 201, body: this.toJson(stored) };
    }).pipe(
      map((json) => Nurse.fromApi(json as NurseApiResponse)),
      catchError((error) => throwError(() => ApiError.fromHttpError(error))),
    );
  }

  /** POST /nurse/login → 200 Nurse (and sets currentNurse) | 400 | 401. */
  login(credentials: LoginCredentials): Observable<Nurse> {
    return this.mockRequest('/nurse/login', () => {
      if (!credentials?.user || !credentials?.password) {
        return {
          status: 400,
          body: { success: false, message: 'El usuario y la contraseña son obligatorios' },
        };
      }
      const stored = this.nurses.find((nurse) => nurse.username === credentials.user);
      if (!stored || stored.password !== credentials.password) {
        return {
          status: 401,
          body: { success: false, message: 'Usuario o contraseña incorrectos' },
        };
      }
      return {
        status: 200,
        body: { success: true, message: 'Login correcto', nurse: this.toJson(stored) },
      };
    }).pipe(
      map((response) => Nurse.fromApi((response as LoginApiResponse).nurse)),
      tap((nurse) => this._currentNurse.set(nurse)),
      catchError((error) => throwError(() => ApiError.fromHttpError(error))),
    );
  }

  /**
   * Closes the session immediately. Synchronous on purpose: the backend has no logout
   * endpoint and the session only exists in the client, so there is nothing to subscribe to.
   * (A cold Observable would silently do nothing if someone forgot to subscribe.)
   */
  logout(): void {
    this._currentNurse.set(null);
  }

  /** GET /nurse → 200 Nurse[]. */
  getAll(): Observable<Nurse[]> {
    return this.mockRequest('/nurse', () => ({
      status: 200,
      body: this.nurses.map((nurse) => this.toJson(nurse)),
    })).pipe(
      map((json) => (json as NurseApiResponse[]).map((item) => Nurse.fromApi(item))),
      catchError((error) => throwError(() => ApiError.fromHttpError(error))),
    );
  }

  /**
   * Partial, case- and accent-insensitive search on first name, last name or full name.
   * Optional exact filter by shift. Returns [] when nothing matches (never 404).
   */
  search(criteria: NurseSearchCriteria): Observable<Nurse[]> {
    return this.mockRequest('/nurse/search', () => {
      const term = this.normalize(criteria?.name ?? '');
      const body = this.nurses
        .filter((nurse) => !criteria?.shift || nurse.shift === criteria.shift)
        .filter((nurse) => {
          if (!term) {
            return true;
          }
          const first = this.normalize(nurse.firstName);
          const last = this.normalize(nurse.lastName);
          return first.includes(term) || last.includes(term) || `${first} ${last}`.includes(term);
        })
        .map((nurse) => this.toJson(nurse));
      return { status: 200, body };
    }).pipe(
      map((json) => (json as NurseApiResponse[]).map((item) => Nurse.fromApi(item))),
      catchError((error) => throwError(() => ApiError.fromHttpError(error))),
    );
  }

  /** GET /nurse/{id} → 200 Nurse | 404. */
  getById(id: number): Observable<Nurse> {
    return this.mockRequest(`/nurse/${id}`, () => {
      const stored = this.findStored(id);
      return stored
        ? { status: 200, body: this.toJson(stored) }
        : { status: 404, body: { error: 'Nurse not found' } };
    }).pipe(
      map((json) => Nurse.fromApi(json as NurseApiResponse)),
      catchError((error) => throwError(() => ApiError.fromHttpError(error))),
    );
  }

  /** PUT /nurse/{id} → 200 Nurse | 400 | 404 | 422. Refreshes currentNurse if it is the logged one. */
  update(id: number, data: UpdateNurseData): Observable<Nurse> {
    return this.mockRequest(`/nurse/${id}`, () => {
      const stored = this.findStored(id);
      if (!stored) {
        return { status: 404, body: { error: 'Enfermero no encontrado' } };
      }
      if (!data || Object.keys(data).length === 0) {
        return { status: 400, body: { error: 'Datos no válidos' } };
      }
      if ('internalId' in data) {
        return { status: 422, body: { error: 'El ID interno no se puede modificar' } };
      }
      for (const [field, value] of Object.entries(data)) {
        if (!(UPDATE_FIELDS as string[]).includes(field)) {
          return {
            status: 422,
            body: { error: `El campo '${field}' no existe o no se puede modificar` },
          };
        }
        if (typeof value !== 'string') {
          return { status: 422, body: { error: `El campo '${field}' debe ser un texto` } };
        }
      }

      const errors = this.validate(data, UPDATE_FIELDS, false);
      this.addDuplicateErrors(data, errors, id);
      if (Object.keys(errors).length > 0) {
        // PUT sends one message per field (a string), unlike POST (an array).
        const flat = Object.fromEntries(
          Object.entries(errors).map(([field, messages]) => [field, messages[0]]),
        );
        return { status: 422, body: { errors: flat } };
      }

      for (const field of UPDATE_FIELDS) {
        const value = data[field];
        if (value !== undefined) {
          (stored as Record<string, unknown>)[field] = field === 'password' ? value : value.trim();
        }
      }
      return { status: 200, body: this.toJson(stored) };
    }).pipe(
      map((json) => Nurse.fromApi(json as NurseApiResponse)),
      tap((nurse) => {
        if (this._currentNurse()?.id === nurse.id) {
          this._currentNurse.set(nurse);
        }
      }),
      catchError((error) => throwError(() => ApiError.fromHttpError(error))),
    );
  }

  /** DELETE /nurse/{id} → 200 | 404. Logs out if the deleted nurse is the logged one. */
  delete(id: number): Observable<void> {
    return this.mockRequest(`/nurse/${id}`, () => {
      if (!this.findStored(id)) {
        return { status: 404, body: { error: 'Nurse not found' } };
      }
      this.nurses = this.nurses.filter((nurse) => nurse.id !== id);
      return { status: 200, body: { message: 'Nurse deleted successfully' } };
    }).pipe(
      map(() => undefined),
      tap(() => {
        if (this._currentNurse()?.id === id) {
          this.logout();
        }
      }),
      catchError((error) => throwError(() => ApiError.fromHttpError(error))),
    );
  }

  /**
   * DEV ONLY – remove in FE-2.
   * Logs a sample nurse in instantly, without password, to test profile screens.
   */
  devLoginAs(username: string): void {
    const stored = this.nurses.find((nurse) => nurse.username === username);
    if (!stored) {
      throw new Error(`devLoginAs: unknown username '${username}'`);
    }
    this._currentNurse.set(Nurse.fromApi(this.toJson(stored)));
  }

  // -------------------------------------------------------------------------
  // Mock internals — FE-2 deletes everything below and uses HttpClient instead.
  // -------------------------------------------------------------------------

  /**
   * Simulates an HTTP request. `handler` plays the backend role and runs on subscribe
   * (like a real request). Success: emits the body after MOCK_DELAY_MS. Error (status >= 400):
   * emits an HttpErrorResponse with the backend status and body, also after the delay
   * (`delay` does not delay errors, hence `timer` + `switchMap`).
   */
  private mockRequest(url: string, handler: () => MockResponse): Observable<unknown> {
    return defer(() => {
      const { status, body } = handler();
      if (status < 400) {
        return of(structuredClone(body)).pipe(delay(MOCK_DELAY_MS));
      }
      const error = new HttpErrorResponse({
        status,
        statusText: STATUS_TEXT[status] ?? 'Error',
        error: body,
        url,
      });
      return timer(MOCK_DELAY_MS).pipe(switchMap(() => throwError(() => error)));
    });
  }

  private findStored(id: number): StoredNurse | undefined {
    return this.nurses.find((nurse) => nurse.id === id);
  }

  /** API JSON of a stored nurse: everything except the password. */
  private toJson(stored: StoredNurse): NurseApiResponse {
    const { password: _password, ...json } = stored;
    return json;
  }

  /** Like the backend: every sent field must be a string. */
  private typeErrors(data: object, fields: string[]): Record<string, string[]> | null {
    const errors: Record<string, string[]> = {};
    for (const field of fields) {
      const value = (data as Record<string, unknown>)?.[field];
      if (value !== undefined && typeof value !== 'string') {
        errors[field] = ['Must be a string'];
      }
    }
    return Object.keys(errors).length > 0 ? errors : null;
  }

  /** Same constraints as the backend Nurse entity. `required`: true for POST, false for PUT. */
  private validate(
    data: Partial<RegisterNurseData>,
    fields: (keyof RegisterNurseData)[],
    required: boolean,
  ): Record<string, string[]> {
    const errors: Record<string, string[]> = {};
    const add = (field: string, message: string) => (errors[field] ??= []).push(message);

    for (const field of fields) {
      const value = data[field];
      if (value === undefined && !required) {
        continue;
      }
      const text = value ?? '';
      if (text.trim() === '') {
        add(field, 'This value should not be blank.');
        continue;
      }
      if (field === 'password') {
        if (text.length < 8 || text.length > 72) {
          add(field, 'Password must be 8 to 72 characters long');
        }
        continue;
      }
      if (text.length > MAX_LENGTH[field]) {
        add(
          field,
          `This value is too long. It should have ${MAX_LENGTH[field]} characters or less.`,
        );
      }
      if (field === 'firstName' && !NAME_PATTERN.test(text)) {
        add(field, 'El nombre solo puede contener letras y espacios');
      }
      if (field === 'lastName' && !NAME_PATTERN.test(text)) {
        add(field, 'El apellido solo puede contener letras y espacios');
      }
      if (field === 'email' && !EMAIL_PATTERN.test(text)) {
        add(field, 'This value is not a valid email address.');
      }
      if (field === 'shift' && !(SHIFTS as readonly string[]).includes(text)) {
        add(field, 'The value you selected is not a valid choice.');
      }
    }
    return errors;
  }

  /** Like UniqueEntity in the backend: internalId, licenseNumber, username and email are unique. */
  private addDuplicateErrors(
    data: Partial<RegisterNurseData>,
    errors: Record<string, string[]>,
    ownId: number | null,
  ): void {
    for (const field of UNIQUE_FIELDS) {
      const value = data[field]?.trim().toLowerCase();
      if (!value) {
        continue;
      }
      const taken = this.nurses.some(
        (nurse) => nurse.id !== ownId && nurse[field].toLowerCase() === value,
      );
      if (taken) {
        (errors[field] ??= []).push('This value is already used.');
      }
    }
  }

  /** Lowercase and without accents: "García" → "garcia". */
  private normalize(text: string): string {
    return text
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .trim();
  }
}
