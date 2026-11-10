export interface CatalogRecord {
  name: string;
  salts?: string[];
  manufacturer?: string;
  rxRequired?: boolean;
}

// Contract for external medicine knowledge bases. Implementations are stubs until API access exists.
export interface CatalogProvider {
  readonly name: string;
  isConfigured(): boolean;
  lookupByName(name: string): Promise<CatalogRecord | null>;
}

export function unconfiguredProvider(name: string, envKey: string): CatalogProvider {
  return {
    name,
    isConfigured: () => Boolean(process.env[envKey]),
    lookupByName: async () => null
  };
}
