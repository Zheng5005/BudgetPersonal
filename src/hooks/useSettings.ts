import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, ensureSettings, type Settings } from '../db/schema';

/**
 * Live settings. Seeding happens in an effect (outside the liveQuery, which
 * runs in a read-only transaction); the query itself only reads.
 */
export function useSettings(): Settings | undefined {
  useEffect(() => {
    void ensureSettings();
  }, []);
  return useLiveQuery(() => db.settings.get(DEFAULT_SETTINGS.id), []);
}