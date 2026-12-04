/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { RaceState, SavedRaceSummary } from '../types/triathlon.ts';

interface DatabaseSchema {
  activeRaceId: string;
  races: Record<string, RaceState>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'races-db.json');

class RaceStorage {
  private db: DatabaseSchema = {
    activeRaceId: 'race-default',
    races: {},
  };
  private saveTimeout: NodeJS.Timeout | null = null;

  constructor() {
    this.ensureDirectory();
  }

  private ensureDirectory() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
    } catch (err) {
      console.error('Failed to create data directory:', err);
    }
  }

  /**
   * Initializes the database from disk, or seeds with default race state.
   */
  public init(defaultState: RaceState): RaceState {
    this.ensureDirectory();
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseSchema;
        if (parsed && parsed.races && parsed.activeRaceId && parsed.races[parsed.activeRaceId]) {
          this.db = parsed;
          console.log(`[Storage] Loaded persistent database from disk. Active race: "${this.db.races[this.db.activeRaceId].raceName}"`);
          return this.db.races[this.db.activeRaceId];
        }
      }
    } catch (err) {
      console.warn('[Storage] Could not load existing races-db.json, initializing fresh store:', err);
    }

    // Initialize with default state
    const defaultId = 'race-default';
    const seededRace: RaceState = {
      ...defaultState,
      id: defaultId,
    };

    this.db = {
      activeRaceId: defaultId,
      races: {
        [defaultId]: seededRace,
      },
    };

    this.persistSync();
    return seededRace;
  }

  /**
   * Schedule debounced write to disk to minimize I/O overhead.
   */
  public schedulePersist() {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }
    this.saveTimeout = setTimeout(() => {
      this.persistSync();
    }, 400);
  }

  /**
   * Synchronously writes DB to disk.
   */
  public persistSync() {
    try {
      this.ensureDirectory();
      const tmpFile = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(this.db, null, 2), 'utf-8');
      fs.renameSync(tmpFile, DB_FILE);
    } catch (err) {
      console.error('[Storage] Error saving persistent database:', err);
    }
  }

  public getActiveRace(): RaceState {
    return this.db.races[this.db.activeRaceId];
  }

  public getRace(raceId: string): RaceState | undefined {
    return this.db.races[raceId];
  }

  public saveActiveRace(state: RaceState) {
    if (!state.id) {
      state.id = this.db.activeRaceId || 'race-default';
    }
    state.updatedAt = state.updatedAt || Date.now();
    this.db.races[state.id] = state;
    this.db.activeRaceId = state.id;
    this.persistSync();
  }

  public listRaces(): SavedRaceSummary[] {
    return Object.values(this.db.races).map((race) => ({
      id: race.id || 'race-default',
      name: race.raceName,
      date: race.raceDate,
      location: race.raceLocation,
      athletesCount: race.competitors.length,
      passesCount: race.records.length,
      hasMap: Boolean(race.routeMap?.imageUrl),
      lastModified: race.startTime || Date.now(),
      description: race.description,
      weather: race.weather,
      organizer: race.organizer,
      cardThemeColor: race.cardThemeColor,
    }));
  }

  public createRace(
    name: string,
    date: string,
    location: string,
    cloneFrom?: RaceState
  ): RaceState {
    const newId = `race-${Date.now()}`;
    const newRace: RaceState = {
      id: newId,
      raceName: name.trim() || 'Nuevo Evento de Triatlón',
      raceDate: date || new Date().toISOString().split('T')[0],
      raceLocation: location.trim() || 'Circuito de Ciclismo',
      description: 'Circuito cerrado de ciclismo sobre asfalto. Zona de transición Box T1 activa.',
      weather: '23°C · Despejado y brisa suave',
      organizer: 'Comité Organizador de Triatlón',
      cardThemeColor: '#6366f1',
      startTime: null,
      isLive: true,
      categories: cloneFrom ? JSON.parse(JSON.stringify(cloneFrom.categories)) : [],
      checkpoints: cloneFrom ? JSON.parse(JSON.stringify(cloneFrom.checkpoints)) : [],
      competitors: [],
      records: [],
      connectedJudges: cloneFrom?.connectedJudges || 1,
      routeMap: cloneFrom?.routeMap ? JSON.parse(JSON.stringify(cloneFrom.routeMap)) : undefined,
    };

    this.db.races[newId] = newRace;
    this.db.activeRaceId = newId;
    this.persistSync();
    return newRace;
  }

  public switchRace(raceId: string): RaceState | null {
    if (this.db.races[raceId]) {
      this.db.activeRaceId = raceId;
      this.persistSync();
      return this.db.races[raceId];
    }
    return null;
  }

  public duplicateRace(sourceRaceId: string, newName: string): RaceState | null {
    const source = this.db.races[sourceRaceId];
    if (!source) return null;

    const newId = `race-${Date.now()}`;
    const duplicated: RaceState = {
      ...JSON.parse(JSON.stringify(source)),
      id: newId,
      raceName: newName.trim() || `${source.raceName} (Copia)`,
      records: [], // Reset passes for the new race
      startTime: null,
    };

    this.db.races[newId] = duplicated;
    this.db.activeRaceId = newId;
    this.persistSync();
    return duplicated;
  }

  public deleteRace(raceId: string): boolean {
    const keys = Object.keys(this.db.races);
    if (keys.length <= 1) {
      return false; // Prevent deleting the only remaining race
    }
    if (!this.db.races[raceId]) return false;

    delete this.db.races[raceId];
    if (this.db.activeRaceId === raceId) {
      this.db.activeRaceId = Object.keys(this.db.races)[0];
    }
    this.persistSync();
    return true;
  }

  public restoreBackup(restored: RaceState): RaceState {
    const id = restored.id || `race-${Date.now()}`;
    restored.id = id;
    this.db.races[id] = restored;
    this.db.activeRaceId = id;
    this.persistSync();
    return restored;
  }
}

export const raceStorage = new RaceStorage();
