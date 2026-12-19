/**
 * localStorage access that never throws.
 *
 * Safari private mode and a full quota make setItem throw; some embedded
 * WebViews throw on access itself. Persisted UI preferences are never worth
 * breaking a table callback over, so failures degrade to "not saved".
 */
export function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage unavailable — keep the value for this session only.
  }
}

export function storageRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage unavailable — nothing to remove.
  }
}
