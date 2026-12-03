import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { ApiError } from '../models/api-error';
import { Nurse } from '../models/nurse';
import { RegisterNurseData } from '../models/nurse-requests';
import { NurseService } from './nurse-service';

/** Subscribes, advances the fake clock past the mock delay and returns what was emitted. */
async function settle<T>(request: Observable<T>): Promise<{ value?: T; error?: ApiError }> {
  const outcome: { value?: T; error?: ApiError } = {};
  request.subscribe({
    next: (value) => (outcome.value = value),
    error: (error: ApiError) => (outcome.error = error),
  });
  await vi.advanceTimersByTimeAsync(1000);
  return outcome;
}

const NEW_NURSE: RegisterNurseData = {
  internalId: 'NUR-0100',
  firstName: 'Laia',
  lastName: 'Serra Font',
  licenseNumber: '08-28-50001',
  username: 'lserra',
  email: 'laia.serra@nurses.example',
  shift: 'afternoon',
  password: 'Password123',
};

describe('NurseService', () => {
  let service: NurseService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    service = TestBed.inject(NurseService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts without a logged nurse', () => {
    expect(service.currentNurse()).toBeNull();
    expect(service.isLogged()).toBe(false);
  });

  describe('login', () => {
    it('returns the nurse and stores it in currentNurse with valid credentials', async () => {
      const { value, error } = await settle(
        service.login({ user: 'lferrer', password: 'Password123' }),
      );

      expect(error).toBeUndefined();
      expect(value).toBeInstanceOf(Nurse);
      expect(value?.username).toBe('lferrer');
      expect(service.currentNurse()?.id).toBe(1);
      expect(service.isLogged()).toBe(true);
    });

    it('fails with 401 and keeps the session closed with a wrong password', async () => {
      const { value, error } = await settle(
        service.login({ user: 'lferrer', password: 'wrong-pass' }),
      );

      expect(value).toBeUndefined();
      expect(error).toBeInstanceOf(ApiError);
      expect(error?.status).toBe(401);
      expect(error?.message).toBe('Usuario o contraseña incorrectos');
      expect(service.isLogged()).toBe(false);
    });

    it('fails with 400 when user or password are empty', async () => {
      const { error } = await settle(service.login({ user: '', password: '' }));

      expect(error?.status).toBe(400);
    });

    it('does nothing until subscribed (cold observable, like HttpClient)', async () => {
      service.login({ user: 'lferrer', password: 'Password123' });
      await vi.advanceTimersByTimeAsync(1000);

      expect(service.isLogged()).toBe(false);
    });

    it('waits the mock delay before emitting', async () => {
      let emitted = false;
      service.login({ user: 'lferrer', password: 'Password123' }).subscribe(() => (emitted = true));

      await vi.advanceTimersByTimeAsync(100);
      expect(emitted).toBe(false);
      await vi.advanceTimersByTimeAsync(400);
      expect(emitted).toBe(true);
    });
  });

  describe('logout', () => {
    it('clears currentNurse synchronously, without subscribe or waiting', () => {
      service.devLoginAs('mroca');
      expect(service.isLogged()).toBe(true);

      const result = service.logout();

      expect(result).toBeUndefined();
      expect(service.currentNurse()).toBeNull();
      expect(service.isLogged()).toBe(false);
    });

    it('does nothing (and does not fail) when nobody is logged in', () => {
      expect(() => service.logout()).not.toThrow();
      expect(service.isLogged()).toBe(false);
    });
  });

  describe('register', () => {
    it('creates a nurse with a new id and returns it without password', async () => {
      const { value } = await settle(service.register(NEW_NURSE));

      expect(value?.id).toBe(8);
      expect(value?.fullName).toBe('Laia Serra Font');
      expect(value).not.toHaveProperty('password');
      expect(service.isLogged()).toBe(false);

      const all = await settle(service.getAll());
      expect(all.value).toHaveLength(8);
    });

    it('fails with 422 and field errors for duplicated unique fields', async () => {
      const { value, error } = await settle(
        service.register({
          ...NEW_NURSE,
          internalId: 'NUR-0001',
          username: 'lferrer',
          email: 'LUCIA.FERRER@nurses.example',
        }),
      );

      expect(value).toBeUndefined();
      expect(error?.status).toBe(422);
      expect(error?.errorsFor('internalId')).toEqual(['This value is already used.']);
      expect(error?.errorsFor('username')).toEqual(['This value is already used.']);
      expect(error?.errorsFor('email')).toEqual(['This value is already used.']);
      expect(error?.errorsFor('licenseNumber')).toEqual([]);
    });

    it('fails with 422 for invalid fields (password length, email, shift, name)', async () => {
      const { error } = await settle(
        service.register({
          ...NEW_NURSE,
          firstName: 'R2D2',
          email: 'not-an-email',
          shift: 'evening' as never,
          password: 'short',
        }),
      );

      expect(error?.status).toBe(422);
      expect(Object.keys(error?.fieldErrors ?? {}).sort()).toEqual(
        ['email', 'firstName', 'password', 'shift'].sort(),
      );
    });
  });

  describe('search', () => {
    it('matches partially and ignores case', async () => {
      const { value } = await settle(service.search({ name: 'MAR' }));

      expect(value?.map((nurse) => nurse.username).sort()).toEqual(
        ['dtorres', 'mroca', 'msanchez'].sort(),
      );
    });

    it('ignores accents and also matches the last name', async () => {
      const { value } = await settle(service.search({ name: 'garcia' }));

      expect(value?.map((nurse) => nurse.username)).toEqual(['jgarcia']);
    });

    it('filters by shift when given', async () => {
      const { value } = await settle(service.search({ name: 'mar', shift: 'night' }));

      expect(value?.map((nurse) => nurse.username)).toEqual(['mroca']);
    });

    it('returns an empty list (not 404) when nothing matches', async () => {
      const { value, error } = await settle(service.search({ name: 'zzz' }));

      expect(error).toBeUndefined();
      expect(value).toEqual([]);
    });
  });

  describe('getById', () => {
    it('returns the nurse', async () => {
      const { value } = await settle(service.getById(3));

      expect(value?.username).toBe('aperez');
    });

    it('fails with 404 when it does not exist', async () => {
      const { error } = await settle(service.getById(999));

      expect(error?.status).toBe(404);
      expect(error?.message).toBe('Nurse not found');
    });
  });

  describe('update', () => {
    it('refreshes currentNurse when the logged nurse is updated', async () => {
      await settle(service.login({ user: 'lferrer', password: 'Password123' }));
      const before = service.currentNurse();

      const { value } = await settle(service.update(1, { shift: 'night', lastName: 'Ferrer' }));

      expect(value?.shift).toBe('night');
      expect(service.currentNurse()).not.toBe(before);
      expect(service.currentNurse()?.shift).toBe('night');
      expect(service.currentNurse()?.fullName).toBe('Lucía Ferrer');
    });

    it('does not touch currentNurse when another nurse is updated', async () => {
      service.devLoginAs('lferrer');
      const before = service.currentNurse();

      await settle(service.update(2, { shift: 'morning' }));

      expect(service.currentNurse()).toBe(before);
    });

    it('fails with 404 for an unknown id', async () => {
      const { error } = await settle(service.update(999, { shift: 'night' }));

      expect(error?.status).toBe(404);
    });

    it('fails with 422 when the email is already used by another nurse', async () => {
      const { error } = await settle(service.update(2, { email: 'lucia.ferrer@nurses.example' }));

      expect(error?.status).toBe(422);
      expect(error?.errorsFor('email')).toEqual(['This value is already used.']);
    });

    it('fails with 400 for an empty body', async () => {
      const { error } = await settle(service.update(2, {}));

      expect(error?.status).toBe(400);
    });
  });

  describe('delete', () => {
    it('deletes the logged nurse and logs out', async () => {
      service.devLoginAs('smolina');

      const { error } = await settle(service.delete(5));

      expect(error).toBeUndefined();
      expect(service.isLogged()).toBe(false);
      expect((await settle(service.getById(5))).error?.status).toBe(404);
    });

    it('keeps the session when another nurse is deleted', async () => {
      service.devLoginAs('smolina');

      await settle(service.delete(2));

      expect(service.currentNurse()?.username).toBe('smolina');
    });

    it('fails with 404 when it does not exist', async () => {
      const { error } = await settle(service.delete(999));

      expect(error?.status).toBe(404);
    });
  });
});
