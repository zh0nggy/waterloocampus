import type { GradedTerrain } from "./terrain";

export interface CampusGrade {
  terrain: GradedTerrain;
  lotHeights: Map<string, number>;
  lakeHeights: Map<string, number>;
  preCarveHeights?: Float32Array;
}

// Store one revision only. Private browsing, quota limits or a blocked database
// must never prevent loading the full scene.
async function access(revision: string, save?: CampusGrade): Promise<CampusGrade | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("waterloo-campus-terrain", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("grade");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      request.onsuccess = () => request.result.close();
      reject(new Error("Terrain cache is busy"));
    };
  });
  try {
    const store = db.transaction("grade", save ? "readwrite" : "readonly").objectStore("grade");
    if (save) {
      store.clear();
      store.put(save, revision);
      return;
    }
    return await new Promise<CampusGrade | undefined>((resolve, reject) => {
      const read = store.get(revision);
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
    });
  } finally {
    db.close();
  }
}

export function loadGrade(revision: string) {
  return Promise.race([
    access(revision).catch(() => undefined),
    new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), 500)),
  ]);
}

export function saveGrade(revision: string, data: CampusGrade) {
  void access(revision, data).catch(() => undefined);
}
