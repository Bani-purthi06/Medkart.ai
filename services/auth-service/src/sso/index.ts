// Deferred: OIDC / SAML for B2B customers. Not implemented in this phase.
export const SSO_STATUS = 'NOT_IMPLEMENTED' as const;

export function ssoLogin(): never {
  throw new Error('SSO is not implemented');
}
