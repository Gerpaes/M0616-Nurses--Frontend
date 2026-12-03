import { HttpErrorResponse } from '@angular/common/http';
import { ApiError } from './api-error';
import { DEFAULT_PROFILE_IMAGE, Nurse, NurseApiResponse } from './nurse';

const JSON_NURSE: NurseApiResponse = {
  id: 1,
  internalId: 'NUR-0001',
  firstName: 'Lucía',
  lastName: 'Ferrer Vidal',
  licenseNumber: '08-28-41237',
  username: 'lferrer',
  email: 'lucia.ferrer@nurses.example',
  shift: 'morning',
};

describe('Nurse', () => {
  it('is built from the API JSON', () => {
    const nurse = Nurse.fromApi(JSON_NURSE);

    expect(nurse).toBeInstanceOf(Nurse);
    expect(nurse.fullName).toBe('Lucía Ferrer Vidal');
  });

  it('uses the default image when there is no profile image', () => {
    expect(Nurse.fromApi(JSON_NURSE).avatarUrl).toBe(DEFAULT_PROFILE_IMAGE);
    expect(Nurse.fromApi({ ...JSON_NURSE, profileImageUrl: null }).avatarUrl).toBe(
      DEFAULT_PROFILE_IMAGE,
    );
    expect(Nurse.fromApi({ ...JSON_NURSE, profileImageUrl: '/img/a.svg' }).avatarUrl).toBe(
      '/img/a.svg',
    );
  });
});

describe('ApiError.fromHttpError', () => {
  const http = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

  it('reads {error}', () => {
    const error = ApiError.fromHttpError(http(404, { error: 'Nurse not found' }));

    expect(error.status).toBe(404);
    expect(error.message).toBe('Nurse not found');
    expect(error.hasFieldErrors).toBe(false);
  });

  it('reads {success, message}', () => {
    const error = ApiError.fromHttpError(http(401, { success: false, message: 'Bad login' }));

    expect(error.message).toBe('Bad login');
  });

  it('normalizes field errors sent as arrays (POST) or strings (PUT)', () => {
    expect(
      ApiError.fromHttpError(http(422, { errors: { email: ['a', 'b'] } })).fieldErrors,
    ).toEqual({
      email: ['a', 'b'],
    });
    expect(ApiError.fromHttpError(http(422, { errors: { email: 'a' } })).fieldErrors).toEqual({
      email: ['a'],
    });
  });
});
