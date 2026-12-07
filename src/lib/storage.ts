import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  LineupDraft,
  OutboxItem,
  RefereeMatch,
  SavedLineupTemplate,
  TeamRoster,
} from '../types/volleyball';

interface VoleyDBSchema extends DBSchema {
  teams: {
    key: string;
    value: TeamRoster;
  };
  templates: {
    key: string;
    value: SavedLineupTemplate;
  };
  matches: {
    key: string;
    value: RefereeMatch;
  };
  drafts: {
    key: string;
    value: LineupDraft;
  };
  outbox: {
    key: string;
    value: OutboxItem;
  };
  meta: {
    key: string;
    value: { key: string; value: unknown };
  };
}

const DB_NAME = 'setboard-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<VoleyDBSchema>> | null = null;

export function getDB(): Promise<IDBPDatabase<VoleyDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<VoleyDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('teams')) {
          db.createObjectStore('teams', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('templates')) {
          db.createObjectStore('templates', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('matches')) {
          db.createObjectStore('matches', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('drafts')) {
          db.createObjectStore('drafts', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('outbox')) {
          db.createObjectStore('outbox', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      const already = await navigator.storage.persisted();
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported browsers
  }
  return false;
}

export async function isStoragePersisted(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted) {
      return await navigator.storage.persisted();
    }
  } catch {
    // Ignore
  }
  return false;
}

// Teams
export async function listTeams(): Promise<TeamRoster[]> {
  const db = await getDB();
  const items = await db.getAll('teams');
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveTeam(team: TeamRoster): Promise<void> {
  const db = await getDB();
  await db.put('teams', { ...team, updatedAt: Date.now() });
}

export async function deleteTeam(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('teams', id);
}

// Templates
export async function listTemplates(): Promise<SavedLineupTemplate[]> {
  const db = await getDB();
  const items = await db.getAll('templates');
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveTemplate(template: SavedLineupTemplate): Promise<void> {
  const db = await getDB();
  await db.put('templates', { ...template, updatedAt: Date.now() });
}

export async function deleteTemplate(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('templates', id);
}

// Matches (Referee)
export async function listMatches(): Promise<RefereeMatch[]> {
  const db = await getDB();
  const items = await db.getAll('matches');
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getMatchById(id: string): Promise<RefereeMatch | undefined> {
  const db = await getDB();
  return db.get('matches', id);
}

export async function getMatchByCode(code: string): Promise<RefereeMatch | undefined> {
  const matches = await listMatches();
  const target = code.trim().toUpperCase();
  return matches.find((m) => m.code.toUpperCase() === target);
}

export async function saveMatch(match: RefereeMatch): Promise<void> {
  const db = await getDB();
  await db.put('matches', { ...match, updatedAt: Date.now() });
}

export async function deleteMatch(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('matches', id);
}

// Drafts (instant autosave)
export async function getDraft(id = 'active'): Promise<LineupDraft | undefined> {
  const db = await getDB();
  return db.get('drafts', id);
}

export async function saveDraft(draft: LineupDraft): Promise<void> {
  const db = await getDB();
  await db.put('drafts', { ...draft, updatedAt: Date.now() });
}

// Outbox (offline retry queue)
export async function listOutbox(): Promise<OutboxItem[]> {
  const db = await getDB();
  return db.getAll('outbox');
}

export async function enqueueOutbox(item: OutboxItem): Promise<void> {
  const db = await getDB();
  await db.put('outbox', item);
}

export async function removeOutbox(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('outbox', id);
}

// Backup & Restore
export interface BackupBundle {
  version: 1;
  exportedAt: number;
  teams: TeamRoster[];
  templates: SavedLineupTemplate[];
  matches: RefereeMatch[];
}

export async function exportAllData(): Promise<BackupBundle> {
  const [teams, templates, matches] = await Promise.all([
    listTeams(),
    listTemplates(),
    listMatches(),
  ]);
  return {
    version: 1,
    exportedAt: Date.now(),
    teams,
    templates,
    matches,
  };
}

export async function importAllData(rawJson: string): Promise<{
  teams: number;
  templates: number;
  matches: number;
}> {
  const parsed = JSON.parse(rawJson) as Partial<BackupBundle>;
  if (!parsed || parsed.version !== 1) {
    throw new Error('Archivo de copia de seguridad no válido.');
  }
  const db = await getDB();
  const tx = db.transaction(['teams', 'templates', 'matches'], 'readwrite');
  const teams = Array.isArray(parsed.teams) ? parsed.teams : [];
  const templates = Array.isArray(parsed.templates) ? parsed.templates : [];
  const matches = Array.isArray(parsed.matches) ? parsed.matches : [];

  for (const t of teams) await tx.objectStore('teams').put(t);
  for (const tpl of templates) await tx.objectStore('templates').put(tpl);
  for (const m of matches) await tx.objectStore('matches').put(m);
  await tx.done;

  return {
    teams: teams.length,
    templates: templates.length,
    matches: matches.length,
  };
}
