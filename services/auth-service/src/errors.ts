export class AuthError extends Error {
  constructor(
    message: string,
    public readonly status: 400 | 401 | 403 | 409
  ) {
    super(message);
    this.name = 'AuthError';
  }
}
