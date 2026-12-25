type StoreSettingsListener = (version: string) => void;

const globalForEvents = globalThis as unknown as {
  ibfStoreConfigListeners?: Set<StoreSettingsListener>;
  ibfLatestStoreConfigVersion?: string;
};

const listeners =
  globalForEvents.ibfStoreConfigListeners ??
  (globalForEvents.ibfStoreConfigListeners = new Set<StoreSettingsListener>());

export function getInMemoryStoreConfigVersion(): string | undefined {
  return globalForEvents.ibfLatestStoreConfigVersion;
}

export function emitStoreConfigUpdated(version: string): void {
  globalForEvents.ibfLatestStoreConfigVersion = version;
  for (const listener of listeners) {
    try {
      listener(version);
    } catch {
      // Ignore streams that already closed
    }
  }
}

export function subscribeStoreConfigUpdates(
  listener: StoreSettingsListener
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
