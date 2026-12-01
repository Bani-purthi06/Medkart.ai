// Session / CSRF handling per platform. Deliberately not implemented: see docs/research/csrf-session-strategy.md.
export interface PlatformSession {
  headers: Record<string, string>;
  expiresAt: Date;
}

export interface SessionPool {
  acquire(platformSlug: string): Promise<PlatformSession | null>;
}

// Connectors currently fetch public pages anonymously.
export const anonymousSessions: SessionPool = {
  acquire: async () => null
};
