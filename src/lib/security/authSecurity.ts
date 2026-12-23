export interface PasswordValidationResult {
  valid: boolean;
  score: number; // 0 to 5
  checks: {
    minLength: boolean;
    uppercase: boolean;
    lowercase: boolean;
    digit: boolean;
    special: boolean;
  };
  errors: string[];
}

export const ENTERPRISE_PASSWORD_MIN_LENGTH = 10;

export function validateEnterprisePassword(password: string): PasswordValidationResult {
  const checks = {
    minLength: password.length >= ENTERPRISE_PASSWORD_MIN_LENGTH,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    digit: /\d/.test(password),
    special: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(password),
  };

  const errors: string[] = [];
  if (!checks.minLength) errors.push(`At least ${ENTERPRISE_PASSWORD_MIN_LENGTH} characters`);
  if (!checks.uppercase) errors.push('At least 1 uppercase letter (A-Z)');
  if (!checks.lowercase) errors.push('At least 1 lowercase letter (a-z)');
  if (!checks.digit) errors.push('At least 1 numeric digit (0-9)');
  if (!checks.special) errors.push('At least 1 special character (!@#$%^&*)');

  const score = Object.values(checks).filter(Boolean).length;
  return {
    valid: errors.length === 0,
    score,
    checks,
    errors,
  };
}
