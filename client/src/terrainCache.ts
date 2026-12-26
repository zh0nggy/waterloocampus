import type { GradedTerrain } from "./terrain";

export interface CampusGrade {
  terrain: GradedTerrain;
  lotHeights: Map<string, number>;
  lakeHeights: Map<string, number>;
  preCarveHeights?: Float32Array;
}

// Store one revision only. Private browsing, quota limits or a blocked database
// must never prevent loading the full scene.
async function access<T>(name: string, revision: string, save?: T): Promise<T | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("grade");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      request.onsuccess = () => request.result.close();
      reject(new Error("Campus cache is busy"));
    };
  });
  try {
    const store = db.transaction("grade", save ? "readwrite" : "readonly").objectStore("grade");
    if (save) {
      store.clear();
      store.put(save, revision);
      return;
    }
    return await new Promise<T | undefined>((resolve, reject) => {
      const read = store.get(revision);
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
    });
  } finally {
    db.close();
  }
}

export function revisionCache<T>(name: string) {
  const request = (revision: string, save?: T) => Promise.race([
    access<T>(name, revision, save).catch(() => undefined),
    new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), 500)),
  ]);
  return {
    load: (revision: string) => request(revision),
    save: (revision: string, data: T) => request(revision, data),
  };
}

export const { load: loadGrade, save: saveGrade } = revisionCache<CampusGrade>("waterloo-campus-terrain");
