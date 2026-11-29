export const PASSWORD_MIN_CHARACTERS = 8;
export const BCRYPT_MAX_PASSWORD_BYTES = 72;

export function isWithinBcryptPasswordLimit(password: string): boolean {
  return new TextEncoder().encode(password).byteLength <= BCRYPT_MAX_PASSWORD_BYTES;
}
