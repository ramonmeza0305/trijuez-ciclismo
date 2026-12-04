/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type RaceStatus = 'active' | 'finished' | 'dnf' | 'dsq';

export type UserRole = 'keypad_judge' | 'admin' | 'public_spectator';

export interface Competitor {
  id: string;
  bib: number;
  name: string;
  category: string;
  gender: 'M' | 'F';
  club?: string;
  targetLaps: number;
  status: RaceStatus;
  notes?: string;
}

export interface CategoryRule {
  id: string;
  name: string;
  distanceKm: number;
  totalLaps: number;
  color: string;
  description: string;
}

export interface Checkpoint {
  id: string;
  code: string; // e.g. "A", "B", "C", "D"
  name: string; // e.g. "Salida Box Transición", "Retorno Norte"
  km: number; // e.g. 0.0, 10.0, 20.0
  description: string;
  order: number;
  color?: string; // e.g. "#10b981", "#3b82f6"
}

export interface PassRecord {
  id: string;
  bib: number;
  checkpointId: string;
  timestamp: number; // epoch ms
  timeFormatted: string; // HH:mm:ss.ms
  lapNumber: number; // calculated lap (1-indexed)
  judgeName?: string;
  deviceSessionId?: string;
  flagged?: boolean;
  flagReason?: string;
  hasSequenceCut?: boolean;
  cutWarning?: string;
}

export interface CompetitorProgress {
  competitor: Competitor;
  records: PassRecord[];
  completedLaps: number;
  totalPasses: number;
  isComplete: boolean;
  hasSkippedCheckpoint: boolean;
  skippedCheckpointsInfo: string[];
  lastPass?: PassRecord;
  lastCheckpointName?: string;
  averageLapTimeMs?: number;
}

export interface RouteMapPin {
  x: number; // percentage 0-100
  y: number; // percentage 0-100
}

export interface RouteMapConfig {
  imageUrl?: string;
  defaultBg?: 'schematic' | 'satellite' | 'street';
  pins: Record<string, RouteMapPin>;
}

export interface SavedRaceSummary {
  id: string;
  name: string;
  date: string;
  location: string;
  athletesCount: number;
  passesCount: number;
  hasMap: boolean;
  lastModified: number;
  description?: string;
  weather?: string;
  organizer?: string;
  cardThemeColor?: string;
}

export interface RaceState {
  id?: string;
  raceName: string;
  raceDate: string;
  raceLocation: string;
  description?: string;
  weather?: string;
  organizer?: string;
  cardThemeColor?: string;
  startTime: number | null; // epoch ms or null if not started
  isLive: boolean;
  categories: CategoryRule[];
  checkpoints: Checkpoint[];
  competitors: Competitor[];
  records: PassRecord[];
  connectedJudges: number;
  routeMap?: RouteMapConfig;
  updatedAt?: number;
}

export type WsClientAction =
  | { type: 'RECORD_PASS'; payload: { bib: number; checkpointId: string; judgeName?: string; deviceSessionId?: string; id?: string; hasSequenceCut?: boolean; cutWarning?: string } }
  | { type: 'DELETE_RECORD'; payload: { recordId: string } }
  | { type: 'ADD_COMPETITOR'; payload: Competitor }
  | { type: 'UPDATE_COMPETITOR'; payload: Competitor }
  | { type: 'DELETE_COMPETITOR'; payload: { id: string } }
  | { type: 'IMPORT_COMPETITORS'; payload: Competitor[] }
  | { type: 'UPDATE_CHECKPOINTS'; payload: Checkpoint[] }
  | { type: 'UPDATE_CATEGORIES'; payload: CategoryRule[] }
  | { type: 'UPDATE_ROUTE_MAP'; payload: RouteMapConfig }
  | { type: 'UPDATE_RACE_CONFIG'; payload: Partial<RaceState> }
  | { type: 'SET_START_TIME'; payload: { startTime: number | null } }
  | { type: 'RESET_RECORDS' }
  | { type: 'CLEAR_ALL_COMPETITORS' }
  | { type: 'CREATE_RACE'; payload: { name: string; date: string; location: string; cloneCategories?: boolean } }
  | { type: 'SWITCH_RACE'; payload: { raceId: string; fallbackState?: RaceState } }
  | { type: 'DUPLICATE_RACE'; payload: { sourceRaceId: string; newName: string } }
  | { type: 'DELETE_RACE'; payload: { raceId: string } }
  | { type: 'RESTORE_BACKUP'; payload: RaceState };

export type WsServerMessage =
  | { type: 'INIT_STATE'; payload: RaceState; savedRaces?: SavedRaceSummary[] }
  | { type: 'PASS_RECORDED'; payload: PassRecord; recordSummary: { bib: number; lapNumber: number; competitorName: string; isFinalLap: boolean } }
  | { type: 'RECORD_DELETED'; payload: { recordId: string } }
  | { type: 'COMPETITOR_ADDED'; payload: Competitor }
  | { type: 'COMPETITOR_UPDATED'; payload: Competitor }
  | { type: 'COMPETITOR_DELETED'; payload: { id: string } }
  | { type: 'COMPETITORS_IMPORTED'; payload: Competitor[] }
  | { type: 'COMPETITORS_CLEARED' }
  | { type: 'CHECKPOINTS_UPDATED'; payload: Checkpoint[] }
  | { type: 'CATEGORIES_UPDATED'; payload: CategoryRule[] }
  | { type: 'ROUTE_MAP_UPDATED'; payload: RouteMapConfig }
  | { type: 'RACE_CONFIG_UPDATED'; payload: Partial<RaceState> }
  | { type: 'RACES_LIST_UPDATED'; payload: { races: SavedRaceSummary[]; activeRaceId: string } }
  | { type: 'RECORDS_RESET' }
  | { type: 'JUDGES_COUNT'; payload: { count: number } };
