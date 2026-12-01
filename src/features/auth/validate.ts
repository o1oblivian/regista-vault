export const MIN_PASSWORD_LENGTH = 8;

export type CredentialField = 'name' | 'email' | 'password';
export type CredentialErrors = Partial<Record<CredentialField, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

/** Sign in only checks that both fields are filled in properly; the service decides whether they match. */
export function validateSignIn(input: { email: string; password: string }): CredentialErrors {
  const errors: CredentialErrors = {};
  if (!isValidEmail(input.email)) errors.email = 'Enter a valid email address.';
  if (input.password.length === 0) errors.password = 'Enter your password.';
  return errors;
}

export function validateSignUp(input: { name: string; email: string; password: string }): CredentialErrors {
  const errors: CredentialErrors = {};
  if (input.name.trim().length === 0) errors.name = 'Enter your name.';
  if (!isValidEmail(input.email)) errors.email = 'Enter a valid email address.';
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return errors;
}

export function hasErrors(errors: CredentialErrors): boolean {
  return Object.keys(errors).length > 0;
}
