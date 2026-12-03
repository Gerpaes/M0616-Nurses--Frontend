/** Shifts accepted by the backend (Assert\Choice in the Nurse entity). */
export const SHIFTS = ['morning', 'afternoon', 'night'] as const;
export type Shift = (typeof SHIFTS)[number];

/** Image shown when a nurse has no profile picture. Served from /public. */
export const DEFAULT_PROFILE_IMAGE = '/images/default-avatar.svg';

/**
 * Raw JSON of a nurse exactly as the API sends it (camelCase, never includes the password).
 * It is a plain type, not a class: what arrives over the network is a plain object,
 * so it is converted into a Nurse instance with Nurse.fromApi().
 */
export type NurseApiResponse = {
  id: number;
  internalId: string;
  firstName: string;
  lastName: string;
  licenseNumber: string;
  username: string;
  email: string;
  shift: string;
  /** Not sent by the backend yet (profile image is pending). */
  profileImageUrl?: string | null;
};

/** A nurse of the application. Instances are immutable: a change creates a new Nurse. */
export class Nurse {
  constructor(
    readonly id: number,
    readonly internalId: string,
    readonly firstName: string,
    readonly lastName: string,
    readonly licenseNumber: string,
    readonly username: string,
    readonly email: string,
    readonly shift: Shift,
    readonly profileImageUrl?: string,
  ) {}

  /** Builds a Nurse from the API JSON. The only place that knows the JSON shape. */
  static fromApi(json: NurseApiResponse): Nurse {
    return new Nurse(
      json.id,
      json.internalId,
      json.firstName,
      json.lastName,
      json.licenseNumber,
      json.username,
      json.email,
      json.shift as Shift,
      json.profileImageUrl ?? undefined,
    );
  }

  /** "First Last", ready to show in the view. */
  get fullName(): string {
    return `${this.firstName} ${this.lastName}`;
  }

  /** Profile image, or the default one when the nurse has none. */
  get avatarUrl(): string {
    return this.profileImageUrl || DEFAULT_PROFILE_IMAGE;
  }
}
