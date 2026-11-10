// bcrypt ignores bytes past 72, so longer passwords are rejected rather than silently truncated.
export function passwordProblem(password: string): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters';
  if (Buffer.byteLength(password) > 72) return 'Password must be at most 72 bytes';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Password must contain a letter and a digit';
  return null;
}
