import { AnimationProject, ProjectSummary } from '../types/animation';

const DB_NAME = 'flipdesk_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';
const LAST_PROJECT_KEY = 'flipdesk_last_project_id';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectToDB(project: AnimationProject): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    try {
      localStorage.setItem(LAST_PROJECT_KEY, project.id);
    } catch {
      // ignore storage errors
    }
  } catch {
    // Graceful fallback if IndexedDB is restricted
  }
}

export async function loadProjectFromDB(
  id: string
): Promise<AnimationProject | null> {
  try {
    const db = await openDB();
    return await new Promise<AnimationProject | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as AnimationProject) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function listProjectsFromDB(): Promise<ProjectSummary[]> {
  try {
    const db = await openDB();
    const all = await new Promise<AnimationProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as AnimationProject[]) || []);
      req.onerror = () => reject(req.error);
    });
    return all
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((p) => ({
        id: p.id,
        name: p.name,
        width: p.width,
        height: p.height,
        fps: p.fps,
        frameCount: p.frames.length,
        updatedAt: p.updatedAt,
        preview: p.frames[0]?.thumbnail,
      }));
  } catch {
    return [];
  }
}

export async function deleteProjectFromDB(id: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export function getLastOpenedProjectId(): string | null {
  try {
    return localStorage.getItem(LAST_PROJECT_KEY);
  } catch {
    return null;
  }
}
