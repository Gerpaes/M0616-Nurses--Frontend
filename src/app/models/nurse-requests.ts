import { Shift } from './nurse';

/** Body of POST /nurse/new: every field except id, plus the password (8–72 characters). */
export type RegisterNurseData = {
  internalId: string;
  firstName: string;
  lastName: string;
  licenseNumber: string;
  username: string;
  email: string;
  shift: Shift;
  password: string;
};

/** Body of PUT /nurse/{id}: any subset of fields. id and internalId cannot be changed. */
export type UpdateNurseData = Partial<Omit<RegisterNurseData, 'internalId'>>;

/** Body of POST /nurse/login. `user` is the username. */
export type LoginCredentials = {
  user: string;
  password: string;
};

/** Search filters. Partial, case- and accent-insensitive match on first and last name. */
export type NurseSearchCriteria = {
  name?: string;
  /** Prepared for a future filter: exact match on the shift. */
  shift?: Shift;
};
