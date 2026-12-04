/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  CategoryRule,
  Checkpoint,
  Competitor,
  CompetitorProgress,
  PassRecord,
  RaceState,
} from '../types/triathlon.ts';

export const INITIAL_CATEGORIES: CategoryRule[] = [
  {
    id: 'olimpico',
    name: 'Olímpico Estándar',
    distanceKm: 40,
    totalLaps: 4,
    color: '#3b82f6', // blue
    description: '40 km totales divididos en 4 vueltas de 10 km',
  },
  {
    id: 'sprint',
    name: 'Sprint Individual',
    distanceKm: 20,
    totalLaps: 2,
    color: '#10b981', // emerald
    description: '20 km totales divididos en 2 vueltas de 10 km',
  },
  {
    id: 'media_distancia',
    name: 'Media Distancia (70.3)',
    distanceKm: 90,
    totalLaps: 6,
    color: '#f59e0b', // amber
    description: '90 km totales divididos en 6 vueltas de 15 km',
  },
  {
    id: 'promocional',
    name: 'Promocional / Relevos',
    distanceKm: 10,
    totalLaps: 1,
    color: '#8b5cf6', // purple
    description: '10 km vuelta única de iniciación',
  },
];

export const DEFAULT_CHECKPOINT_COLORS: string[] = [
  '#10b981', // A - Emerald
  '#3b82f6', // B - Blue
  '#f59e0b', // C - Amber
  '#8b5cf6', // D - Purple
  '#ec4899', // E - Pink
  '#06b6d4', // F - Cyan
  '#f97316', // G - Orange
  '#14b8a6', // H - Teal
];

export const CHECKPOINT_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

export function getCheckpointCode(cp?: Checkpoint | null, index = 0): string {
  if (!cp) return CHECKPOINT_LETTERS[index % CHECKPOINT_LETTERS.length] || 'A';
  if (cp.code && cp.code.length <= 2 && !cp.code.toUpperCase().startsWith('CP')) {
    return cp.code.toUpperCase();
  }
  // Convert "CP1" -> "A", "CP2" -> "B", etc.
  if (cp.code && cp.code.toUpperCase().startsWith('CP')) {
    const num = parseInt(cp.code.replace(/\D/g, ''), 10);
    if (!isNaN(num) && num > 0) {
      return CHECKPOINT_LETTERS[(num - 1) % CHECKPOINT_LETTERS.length];
    }
  }
  return CHECKPOINT_LETTERS[index % CHECKPOINT_LETTERS.length] || 'A';
}

export function getCheckpointColor(cp?: Checkpoint | null, index = 0): string {
  if (cp?.color) return cp.color;
  const letter = getCheckpointCode(cp, index);
  const letterIndex = CHECKPOINT_LETTERS.indexOf(letter);
  if (letterIndex >= 0) {
    return DEFAULT_CHECKPOINT_COLORS[letterIndex % DEFAULT_CHECKPOINT_COLORS.length];
  }
  return DEFAULT_CHECKPOINT_COLORS[index % DEFAULT_CHECKPOINT_COLORS.length];
}

export const INITIAL_CHECKPOINTS: Checkpoint[] = [
  {
    id: 'cp-1',
    code: 'A',
    name: 'Salida Transición Box (T1)',
    km: 0.0,
    description: 'Montaje de bicicleta e inicio de vuelta',
    order: 1,
    color: '#10b981', // Emerald
  },
  {
    id: 'cp-2',
    code: 'B',
    name: 'Retorno Norte / Pinar',
    km: 4.8,
    description: 'Giro de 180° extremo norte del circuito',
    order: 2,
    color: '#3b82f6', // Blue
  },
  {
    id: 'cp-3',
    code: 'C',
    name: 'Puente Costero / Mirador',
    km: 7.6,
    description: 'Tramo de repecho y paso por av. del Mar',
    order: 3,
    color: '#f59e0b', // Amber
  },
  {
    id: 'cp-4',
    code: 'D',
    name: 'Cierre de Vuelta / Entrada T2',
    km: 10.0,
    description: 'Paso por meta intermedia o desvío a boxes',
    order: 4,
    color: '#8b5cf6', // Purple
  },
];

export const INITIAL_COMPETITORS: Competitor[] = [
  { id: 'c-101', bib: 101, name: 'Carlos Mendoza Ríos', category: 'Olímpico Estándar', gender: 'M', club: 'Triatlón Pacífico', targetLaps: 4, status: 'active' },
  { id: 'c-102', bib: 102, name: 'Valeria Sotomayor', category: 'Olímpico Estándar', gender: 'F', club: 'Club Náutico', targetLaps: 4, status: 'active' },
  { id: 'c-103', bib: 103, name: 'Esteban Morales', category: 'Olímpico Estándar', gender: 'M', club: 'Titanium Tri', targetLaps: 4, status: 'active' },
  { id: 'c-104', bib: 104, name: 'Sofía Larrea Gómez', category: 'Olímpico Estándar', gender: 'F', club: 'Águilas Velo', targetLaps: 4, status: 'active' },
  { id: 'c-105', bib: 105, name: 'Martín Barahona', category: 'Olímpico Estándar', gender: 'M', club: 'Independiente', targetLaps: 4, status: 'active' },
  { id: 'c-106', bib: 106, name: 'Diego Ferrando', category: 'Olímpico Estándar', gender: 'M', club: 'Metropolitan Tri', targetLaps: 4, status: 'active' },
  { id: 'c-107', bib: 107, name: 'Lucía Benavides', category: 'Olímpico Estándar', gender: 'F', club: 'Triatlón Pacífico', targetLaps: 4, status: 'active' },
  { id: 'c-108', bib: 108, name: 'Alejandro Ocampo', category: 'Olímpico Estándar', gender: 'M', club: 'Titanium Tri', targetLaps: 4, status: 'active' },

  { id: 'c-201', bib: 201, name: 'Bruno Valenzuela', category: 'Sprint Individual', gender: 'M', club: 'Veloz Endurance', targetLaps: 2, status: 'active' },
  { id: 'c-202', bib: 202, name: 'Camila Villalobos', category: 'Sprint Individual', gender: 'F', club: 'Águilas Velo', targetLaps: 2, status: 'active' },
  { id: 'c-203', bib: 203, name: 'Sebastián Pardo', category: 'Sprint Individual', gender: 'M', club: 'Costa Brava Tri', targetLaps: 2, status: 'active' },
  { id: 'c-204', bib: 204, name: 'Renata Cisneros', category: 'Sprint Individual', gender: 'F', club: 'Metropolitan Tri', targetLaps: 2, status: 'active' },
  { id: 'c-205', bib: 205, name: 'Joaquín Salcedo', category: 'Sprint Individual', gender: 'M', club: 'Club Náutico', targetLaps: 2, status: 'active' },
  { id: 'c-206', bib: 206, name: 'Daniela Cáceres', category: 'Sprint Individual', gender: 'F', club: 'Titanium Tri', targetLaps: 2, status: 'active' },

  { id: 'c-301', bib: 301, name: 'Rodrigo Zúñiga', category: 'Media Distancia (70.3)', gender: 'M', club: 'Iron Team 70.3', targetLaps: 6, status: 'active' },
  { id: 'c-302', bib: 302, name: 'Mariana Duarte', category: 'Media Distancia (70.3)', gender: 'F', club: 'Ultra Endurance', targetLaps: 6, status: 'active' },
  { id: 'c-303', bib: 303, name: 'Fernando Quintero', category: 'Media Distancia (70.3)', gender: 'M', club: 'Iron Team 70.3', targetLaps: 6, status: 'active' },
  { id: 'c-304', bib: 304, name: 'Gabriela Monroy', category: 'Media Distancia (70.3)', gender: 'F', club: 'Titanium Tri', targetLaps: 6, status: 'active' },

  { id: 'c-401', bib: 401, name: 'Mateo Riquelme', category: 'Promocional / Relevos', gender: 'M', club: 'Escuela Triatlón', targetLaps: 1, status: 'active' },
  { id: 'c-402', bib: 402, name: 'Elena Santoro', category: 'Promocional / Relevos', gender: 'F', club: 'Escuela Triatlón', targetLaps: 1, status: 'active' },
];

export function formatTimeHHMMSSMS(timestamp: number): string {
  const d = new Date(timestamp);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = Math.floor(d.getMilliseconds() / 100);
  return `${hh}:${mm}:${ss}.${ms}`;
}

export function formatDuration(ms: number): string {
  if (ms <= 0) return '00:00';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const remMin = minutes % 60;
    return `${hours}h ${remMin}m ${seconds}s`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function getStartCheckpoint(checkpoints: Checkpoint[]): Checkpoint | undefined {
  if (!checkpoints || checkpoints.length === 0) return undefined;
  const sorted = [...checkpoints].sort((a, b) => a.order - b.order);
  const byCode = sorted.find((cp, idx) => getCheckpointCode(cp, idx) === 'A');
  return byCode || sorted[0];
}

/**
 * Calculates current lap based on official triathlon cycling circuit rules:
 * - Athlete starts captured at Point A (Vuelta 1).
 * - Passes through B, C, D... while remaining on Vuelta 1.
 * - Returning to Point A completes Vuelta 1 and starts Vuelta 2.
 * - Each subsequent return to Point A completes the previous lap and increments to the next lap.
 */
export function calculateNextLapNumber(
  bib: number,
  checkpointId: string,
  existingRecords: PassRecord[],
  checkpoints: Checkpoint[]
): number {
  const competitorRecords = existingRecords.filter((r) => r.bib === bib);
  if (competitorRecords.length === 0) {
    return 1;
  }

  const startCp = getStartCheckpoint(checkpoints);
  const startCpId = startCp ? startCp.id : checkpoints[0]?.id || 'cp-1';

  // Count past records at Point A
  const passesAtA = competitorRecords.filter((r) => r.checkpointId === startCpId).length;

  if (checkpointId === startCpId) {
    // If registering at Point A:
    // 1st time at A = Lap 1
    // 2nd time at A = Lap 2 (Lap 1 completed)
    // 3rd time at A = Lap 3 (Lap 2 completed)
    return passesAtA + 1;
  }

  // If registering at intermediate checkpoints (B, C, D...):
  // Remains on the lap that started at the most recent pass at Point A.
  return Math.max(1, passesAtA);
}

/**
 * Computes competitor progress across all checkpoints and laps.
 */
export function computeCompetitorProgress(
  competitor: Competitor,
  records: PassRecord[],
  checkpoints: Checkpoint[]
): CompetitorProgress {
  const sortedCheckpoints = [...checkpoints].sort((a, b) => a.order - b.order);
  const compRecords = records
    .filter((r) => r.bib === competitor.bib)
    .sort((a, b) => a.timestamp - b.timestamp);

  const startCp = getStartCheckpoint(checkpoints);
  const startCpId = startCp ? startCp.id : sortedCheckpoints[0]?.id || 'cp-1';

  // Completed laps = number of times returned to Point A after initial start
  const passesAtA = compRecords.filter((r) => r.checkpointId === startCpId).length;
  const completedLaps = Math.max(0, passesAtA - 1);
  const isComplete = completedLaps >= competitor.targetLaps;

  // Anomaly detection: Did competitor skip any checkpoint in sequence?
  const skippedInfo: string[] = [];
  let hasSkipped = false;

  // Group records by calculated lap
  const maxLap = Math.max(1, ...compRecords.map((r) => r.lapNumber), completedLaps);
  for (let lap = 1; lap <= Math.min(maxLap, competitor.targetLaps); lap++) {
    const lapRecords = compRecords.filter((r) => r.lapNumber === lap);
    const recordedCpIds = new Set(lapRecords.map((r) => r.checkpointId));

    // Only flag missing if the competitor already passed subsequent checkpoints in that lap
    sortedCheckpoints.forEach((cp, idx) => {
      if (!recordedCpIds.has(cp.id)) {
        // Did they record a checkpoint AFTER this one in the same lap or later lap?
        const hasPassedLaterInSameLap = sortedCheckpoints
          .slice(idx + 1)
          .some((laterCp) => recordedCpIds.has(laterCp.id));
        const hasPassedLaterLaps = compRecords.some((r) => r.lapNumber > lap);

        if (hasPassedLaterInSameLap || hasPassedLaterLaps) {
          hasSkipped = true;
          skippedInfo.push(`Vuelta ${lap}: Omitió Punto ${getCheckpointCode(cp, idx)} (${cp.name})`);
        }
      }
    });
  }

  const lastPass = compRecords.length > 0 ? compRecords[compRecords.length - 1] : undefined;
  const lastCheckpoint = lastPass ? checkpoints.find((cp) => cp.id === lastPass.checkpointId) : undefined;

  return {
    competitor,
    records: compRecords,
    completedLaps,
    totalPasses: compRecords.length,
    isComplete,
    hasSkippedCheckpoint: hasSkipped,
    skippedCheckpointsInfo: skippedInfo,
    lastPass,
    lastCheckpointName: lastCheckpoint ? `Punto ${getCheckpointCode(lastCheckpoint)} · ${lastCheckpoint.name}` : undefined,
  };
}

/**
 * Generates official CSV export string from current race state.
 */
export function generateRaceReportCSV(
  state: RaceState
): string {
  const sortedCps = [...state.checkpoints].sort((a, b) => a.order - b.order);
  const maxLaps = Math.max(1, ...state.competitors.map((c) => c.targetLaps));

  // Build header row: Dorsal, Nombre, Categoría, Género, Club, Vueltas Req, Vueltas Hechas, Estado, [Punto_A_V1, Punto_B_V1, ...], Anomalías
  const headers = [
    'Dorsal',
    'Nombre',
    'Categoria',
    'Genero',
    'Club',
    'Vueltas Requeridas',
    'Vueltas Completadas',
    'Estado Arbitraje',
  ];

  for (let lap = 1; lap <= maxLaps; lap++) {
    for (let cpIdx = 0; cpIdx < sortedCps.length; cpIdx++) {
      const cp = sortedCps[cpIdx];
      headers.push(`Punto_${getCheckpointCode(cp, cpIdx)}_V${lap}_(${cp.km}km)`);
    }
  }
  headers.push('Meta_Final_(Punto_A)');
  headers.push('Anomalias / Faltas Detectadas');

  const rows: string[] = [headers.join(',')];

  const startCp = getStartCheckpoint(state.checkpoints);
  const startCpId = startCp ? startCp.id : sortedCps[0]?.id || 'cp-1';

  state.competitors.forEach((competitor) => {
    const progress = computeCompetitorProgress(competitor, state.records, state.checkpoints);
    const compPassesAtA = progress.records.filter((r) => r.checkpointId === startCpId);
    const finalArrivalAtA = compPassesAtA[competitor.targetLaps];

    const rowCols: string[] = [
      String(competitor.bib),
      `"${competitor.name.replace(/"/g, '""')}"`,
      `"${competitor.category}"`,
      competitor.gender,
      `"${competitor.club || '-'}"`,
      String(competitor.targetLaps),
      String(progress.completedLaps),
      progress.isComplete
        ? 'COMPLETADO'
        : competitor.status === 'dnf'
        ? 'DNF (Abandono)'
        : competitor.status === 'dsq'
        ? 'DSQ (Descalificado)'
        : progress.hasSkippedCheckpoint
        ? 'ALERTA (Checkpoint Omitido)'
        : 'EN RUTA',
    ];

    for (let lap = 1; lap <= maxLaps; lap++) {
      for (const cp of sortedCps) {
        if (lap > competitor.targetLaps) {
          rowCols.push('N/A');
          continue;
        }
        // Check if recorded: for Point A, index lap-1; for others, by lapNumber
        const isStartCp = cp.id === startCpId;
        const pass = isStartCp
          ? compPassesAtA[lap - 1]
          : progress.records.find((r) => r.checkpointId === cp.id && r.lapNumber === lap);

        if (pass) {
          rowCols.push(pass.timeFormatted);
        } else {
          rowCols.push('-');
        }
      }
    }

    // Meta Final (Point A arrival after completing target laps)
    rowCols.push(finalArrivalAtA ? finalArrivalAtA.timeFormatted : '-');

    rowCols.push(`"${progress.skippedCheckpointsInfo.join('; ') || 'Ninguna'}"`);
    rows.push(rowCols.join(','));
  });

  return rows.join('\n');
}

export interface CheckpointSequenceValidation {
  isValid: boolean;
  expectedCheckpointName?: string;
  expectedCheckpointCode?: string;
  warning?: string;
}

/**
 * Validates checkpoint sequence according to official cycling circuit order:
 * Athlete must start at Point A, then go to B, C, D... then back to A.
 * If registering at Point B/C/D without a prior Point A, or if jumping out of consecutive order,
 * returns isValid: false with the expected checkpoint name and code.
 */
export function validateCheckpointSequence(
  bib: number,
  targetCheckpointId: string,
  records: PassRecord[],
  checkpoints: Checkpoint[]
): CheckpointSequenceValidation {
  if (!checkpoints || checkpoints.length <= 1) {
    return { isValid: true };
  }

  const sortedCheckpoints = [...checkpoints].sort((a, b) => a.order - b.order);
  const targetIndex = sortedCheckpoints.findIndex((cp) => cp.id === targetCheckpointId);
  if (targetIndex === -1) {
    return { isValid: true };
  }

  // Athlete's chronological records
  const compRecords = records
    .filter((r) => r.bib === bib)
    .sort((a, b) => a.timestamp - b.timestamp);

  // Case 1: Athlete has NO prior passes
  if (compRecords.length === 0) {
    // Normal start is at Point A (index 0)
    if (targetIndex === 0) {
      return { isValid: true };
    }
    // If captured at B, C, D... with 0 prior passes, Point A was skipped!
    const expectedCp = sortedCheckpoints[0];
    const expectedCode = getCheckpointCode(expectedCp, 0);
    return {
      isValid: false,
      expectedCheckpointName: expectedCp.name,
      expectedCheckpointCode: expectedCode,
      warning: `Sin registro previo en ${expectedCode} (${expectedCp.name})`,
    };
  }

  // Case 2: Athlete has prior passes. Get the most recent pass.
  const lastRecord = compRecords[compRecords.length - 1];
  const lastCpIndex = sortedCheckpoints.findIndex((cp) => cp.id === lastRecord.checkpointId);

  if (lastCpIndex === -1) {
    return { isValid: true };
  }

  // Next expected consecutive checkpoint in loop
  const expectedNextIndex = (lastCpIndex + 1) % sortedCheckpoints.length;

  if (targetIndex === expectedNextIndex) {
    return { isValid: true };
  }

  // Same checkpoint (e.g. repeated tap)
  if (targetIndex === lastCpIndex) {
    return { isValid: true };
  }

  // Checkpoint sequence was skipped!
  const expectedCp = sortedCheckpoints[expectedNextIndex];
  const expectedCode = getCheckpointCode(expectedCp, expectedNextIndex);
  return {
    isValid: false,
    expectedCheckpointName: expectedCp.name,
    expectedCheckpointCode: expectedCode,
    warning: `Salto de punto: No registrado en ${expectedCode} (${expectedCp.name})`,
  };
}
