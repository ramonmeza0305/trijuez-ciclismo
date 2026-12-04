/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  doc,
  setDoc,
  getDoc,
  collection,
  getDocs,
  onSnapshot,
  deleteDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase.ts';
import { RaceState, PassRecord, SavedRaceSummary } from '../types/triathlon.ts';

/**
 * Saves or updates race configuration in Firestore cloud.
 */
export async function syncRaceToCloud(race: Partial<RaceState> & { id: string }): Promise<void> {
  const path = `races/${race.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: race.id,
      lastUpdated: Date.now(),
    };

    if (race.raceName !== undefined) payload.raceName = race.raceName;
    if (race.raceDate !== undefined) payload.raceDate = race.raceDate;
    if (race.raceLocation !== undefined) payload.raceLocation = race.raceLocation;
    if (race.description !== undefined) payload.description = race.description;
    if (race.weather !== undefined) payload.weather = race.weather;
    if (race.organizer !== undefined) payload.organizer = race.organizer;
    if (race.cardThemeColor !== undefined) payload.cardThemeColor = race.cardThemeColor;
    if (race.startTime !== undefined) payload.startTime = race.startTime;
    if (race.isLive !== undefined) payload.isLive = race.isLive;
    if (race.categories !== undefined) payload.categories = race.categories;
    if (race.checkpoints !== undefined) payload.checkpoints = race.checkpoints;
    if (race.competitors !== undefined) payload.competitors = race.competitors;
    if (race.routeMap !== undefined) payload.routeMap = race.routeMap;

    await setDoc(doc(db, 'races', race.id), payload, { merge: true });
    console.log(`[Cloud Sync] Carrera "${race.raceName || race.id}" sincronizada en Firestore.`);
  } catch (error) {
    console.warn('[Cloud Sync Error] No se pudo guardar carrera en Firestore:', error);
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {}
  }
}

/**
 * Saves a checkpoint pass record into Firestore cloud subcollection.
 */
export async function syncPassToCloud(raceId: string, record: PassRecord): Promise<void> {
  const path = `races/${raceId}/passes/${record.id}`;
  try {
    await setDoc(doc(db, 'races', raceId, 'passes', record.id), {
      ...record,
      raceId,
      cloudSavedAt: Date.now(),
    });
    console.log(`[Cloud Sync] Pase #${record.bib} guardado en Firestore.`);
  } catch (error) {
    console.warn('[Cloud Sync Error] No se pudo guardar pase en Firestore:', error);
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {}
  }
}

/**
 * Deletes a pass record from Firestore cloud.
 */
export async function deletePassFromCloud(raceId: string, recordId: string): Promise<void> {
  const path = `races/${raceId}/passes/${recordId}`;
  try {
    await deleteDoc(doc(db, 'races', raceId, 'passes', recordId));
    console.log(`[Cloud Sync] Pase ${recordId} eliminado de Firestore.`);
  } catch (error) {
    console.warn('[Cloud Sync Error] No se pudo eliminar pase de Firestore:', error);
    try {
      handleFirestoreError(error, OperationType.DELETE, path);
    } catch {}
  }
}

/**
 * Listens for real-time changes to the active race document in Firestore.
 */
export function subscribeToRaceDocument(
  raceId: string,
  onUpdate: (data: Partial<RaceState>) => void
): () => void {
  const path = `races/${raceId}`;
  const unsub = onSnapshot(
    doc(db, 'races', raceId),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<RaceState>;
        onUpdate(data);
      }
    },
    (error) => {
      console.warn('[Cloud Sync] Error en listener de carrera:', error);
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {}
    }
  );
  return unsub;
}

/**
 * Listens for real-time changes to passes of a race in Firestore.
 */
export function subscribeToRacePasses(
  raceId: string,
  onPassesLoaded: (passes: PassRecord[]) => void
): () => void {
  const path = `races/${raceId}/passes`;
  const unsub = onSnapshot(
    collection(db, 'races', raceId, 'passes'),
    (snap) => {
      const records: PassRecord[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as PassRecord;
        if (data && data.id && data.bib) {
          records.push(data);
        }
      });
      // Sort chronologically
      records.sort((a, b) => a.timestamp - b.timestamp);
      onPassesLoaded(records);
    },
    (error) => {
      console.warn('[Cloud Sync] Error en listener de pases:', error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {}
    }
  );
  return unsub;
}

/**
 * Fetches all saved races summaries from Firestore cloud.
 */
export async function fetchAllCloudRaces(): Promise<SavedRaceSummary[]> {
  const path = 'races';
  try {
    const snap = await getDocs(collection(db, 'races'));
    const list: SavedRaceSummary[] = [];
    snap.forEach((d) => {
      const data = d.data() as Partial<RaceState>;
      if (data && data.id && data.raceName) {
        list.push({
          id: data.id,
          name: data.raceName,
          date: data.raceDate || new Date().toISOString().split('T')[0],
          location: data.raceLocation || 'Circuito',
          athletesCount: data.competitors?.length || 0,
          passesCount: data.records?.length || 0,
          hasMap: Boolean(data.routeMap?.imageUrl),
          lastModified: (data as any).lastUpdated || Date.now(),
          description: data.description,
          weather: data.weather,
          organizer: data.organizer,
          cardThemeColor: data.cardThemeColor,
        });
      }
    });
    return list;
  } catch (error) {
    console.warn('[Cloud Sync] No se pudieron listar carreras de Firestore:', error);
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch {}
    return [];
  }
}
