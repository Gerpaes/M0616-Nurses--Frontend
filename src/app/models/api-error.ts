import { HttpErrorResponse } from '@angular/common/http';

/** Field errors: field name → list of messages. */
export type FieldErrors = Record<string, string[]>;

/**
 * Error emitted by every NurseService method, both with local data and with the real API.
 * Screens only need this class: `if (err instanceof ApiError && err.status === 401) ...`
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fieldErrors: FieldErrors = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get hasFieldErrors(): boolean {
    return Object.keys(this.fieldErrors).length > 0;
  }

  /** Messages of one field, or an empty list. */
  errorsFor(field: string): string[] {
    return this.fieldErrors[field] ?? [];
  }

  /**
   * Normalizes any backend error body into an ApiError. Bodies the backend sends:
   * - { error: string }                       400, 404, 409, some 422
   * - { success: false, message: string }     400, 401 (login)
   * - { errors: { field: string[] } }         422 on POST
   * - { errors: { field: string } }           422 on PUT
   */
  static fromHttpError(error: unknown): ApiError {
    if (error instanceof ApiError) {
      return error;
    }
    if (!(error instanceof HttpErrorResponse)) {
      return new ApiError(0, error instanceof Error ? error.message : 'Unknown error');
    }

    const body = (error.error ?? {}) as {
      message?: unknown;
      error?: unknown;
      errors?: Record<string, string | string[]>;
    };

    const fieldErrors: FieldErrors = {};
    for (const [field, messages] of Object.entries(body.errors ?? {})) {
      fieldErrors[field] = Array.isArray(messages) ? messages : [messages];
    }

    const message =
      (typeof body.message === 'string' && body.message) ||
      (typeof body.error === 'string' && body.error) ||
      (Object.keys(fieldErrors).length > 0 ? 'Validation failed' : '') ||
      error.statusText ||
      'Unknown error';

    return new ApiError(error.status, message, fieldErrors);
  }
}
