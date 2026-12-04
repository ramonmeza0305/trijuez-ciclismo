/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Checkpoint, Competitor, PassRecord } from '../types/triathlon.ts';
import { getCheckpointCode, getStartCheckpoint } from './arbitration.ts';
import { formatDuration, formatTimeHHMMSSMS } from './arbitration.ts';

export interface LapSplit {
  lapNumber: number;
  lapTimeMs: number;
  lapTimeFormatted: string;
  cumulativeTimeMs: number;
  cumulativeTimeFormatted: string;
  endTimestamp: number;
}

export interface ConsolidatedAthleteState {
  bib: number;
  competitor: Competitor;
  currentLap: number;
  completedLaps: number;
  targetLaps: number;
  isComplete: boolean;
  lastCheckpoint?: Checkpoint;
  lastPass?: PassRecord;
  totalPasses: number;
  totalElapsedTimeMs: number;
  totalElapsedFormatted: string;
  lapSplits: LapSplit[];
  hasCutCourse: boolean;
  cutCourseReason?: string;
  records: PassRecord[];
}

export interface ConsolidatedRaceState {
  athletes: ConsolidatedAthleteState[];
  athletesByBib: Map<number, ConsolidatedAthleteState>;
  totalFinished: number;
  totalOnCourse: number;
  totalAnomalies: number;
  deduplicatedRecordsCount: number;
}

/**
 * Consolidates multiple readings of the same bib at the same checkpoint
 * recorded by different operators within an interval of X seconds (default 15s),
 * keeping the earliest timestamp.
 */
export function consolidateDuplicatePasses(
  records: PassRecord[],
  debounceWindowSec = 15
): PassRecord[] {
  if (!records || records.length === 0) return [];

  const windowMs = debounceWindowSec * 1000;
  // Sort chronologically
  const sorted = [...records].sort((a, b) => a.timestamp - b.timestamp);
  const consolidated: PassRecord[] = [];

  for (const record of sorted) {
    const isDuplicate = consolidated.some((existing) => {
      return (
        existing.bib === record.bib &&
        existing.checkpointId === record.checkpointId &&
        Math.abs(record.timestamp - existing.timestamp) < windowMs
      );
    });

    if (!isDuplicate) {
      consolidated.push(record);
    }
  }

  return consolidated;
}

/**
 * Calculates net lap split times for an athlete.
 * In a closed circuit:
 * - 1st pass at Point A (or race start) initiates Lap 1.
 * - 2nd pass at Point A completes Lap 1 and starts Lap 2.
 * - 3rd pass at Point A completes Lap 2 and starts Lap 3, etc.
 */
export function calculateLapSplits(
  bib: number,
  records: PassRecord[],
  checkpoints: Checkpoint[],
  raceStartTime?: number | null
): LapSplit[] {
  const startCp = getStartCheckpoint(checkpoints);
  const startCpId = startCp ? startCp.id : checkpoints[0]?.id || 'cp-1';

  const passesAtA = records
    .filter((r) => r.bib === bib && r.checkpointId === startCpId)
    .sort((a, b) => a.timestamp - b.timestamp);

  if (passesAtA.length <= 1) {
    return [];
  }

  const splits: LapSplit[] = [];
  const baseTime = passesAtA[0].timestamp || (raceStartTime || 0);

  for (let i = 1; i < passesAtA.length; i++) {
    const prevTimestamp = passesAtA[i - 1].timestamp;
    const currentTimestamp = passesAtA[i].timestamp;
    const lapTimeMs = Math.max(0, currentTimestamp - prevTimestamp);
    const cumulativeTimeMs = Math.max(0, currentTimestamp - baseTime);

    splits.push({
      lapNumber: i,
      lapTimeMs,
      lapTimeFormatted: formatDuration(lapTimeMs),
      cumulativeTimeMs,
      cumulativeTimeFormatted: formatDuration(cumulativeTimeMs),
      endTimestamp: currentTimestamp,
    });
  }

  return splits;
}

/**
 * Main consolidated race processing function:
 * - Receives stream of pass events
 * - Deduplicates multi-operator readings (< 15s)
 * - Verifies mandatory checkpoint order sequence (A -> B -> C -> D...)
 * - Assigns exact current lap based on Point A returns
 * - Calculates cumulative total time and per-lap times
 * - Emits cut-course (recorte) anomaly if mandatory checkpoints were skipped
 */
export function processRaceEventStream(
  competitors: Competitor[],
  records: PassRecord[],
  checkpoints: Checkpoint[],
  raceStartTime?: number | null,
  debounceWindowSec = 15
): ConsolidatedRaceState {
  const sortedCheckpoints = [...checkpoints].sort((a, b) => a.order - b.order);
  const cpMap = new Map<string, Checkpoint>(checkpoints.map((cp) => [cp.id, cp]));
  const startCp = getStartCheckpoint(checkpoints);
  const startCpId = startCp ? startCp.id : sortedCheckpoints[0]?.id || 'cp-1';

  // 1. Consolidate raw pass stream against multi-operator duplicates
  const cleanRecords = consolidateDuplicatePasses(records, debounceWindowSec);

  // Group records by bib
  const recordsByBib = new Map<number, PassRecord[]>();
  for (const r of cleanRecords) {
    const list = recordsByBib.get(r.bib) || [];
    list.push(r);
    recordsByBib.set(r.bib, list);
  }

  const effectiveStartTime = raceStartTime || (cleanRecords[0]?.timestamp ? cleanRecords[0].timestamp : Date.now());

  const athleteStates: ConsolidatedAthleteState[] = competitors.map((comp) => {
    const compRecords = (recordsByBib.get(comp.bib) || []).sort((a, b) => a.timestamp - b.timestamp);
    const totalPasses = compRecords.length;
    const lastPass = totalPasses > 0 ? compRecords[totalPasses - 1] : undefined;
    const lastCheckpoint = lastPass ? cpMap.get(lastPass.checkpointId) : undefined;

    // Completed laps = passes at Point A minus 1 (first pass is start)
    const passesAtA = compRecords.filter((r) => r.checkpointId === startCpId).length;
    const completedLaps = Math.max(0, passesAtA - 1);
    const isComplete = completedLaps >= comp.targetLaps;

    // Current lap calculation:
    // If registered at A: passesAtA (1st is V1, 2nd is V2, etc.)
    // If registered at B, C, D: remains on Math.max(1, passesAtA)
    let currentLap = 1;
    if (lastPass) {
      if (lastPass.checkpointId === startCpId) {
        currentLap = Math.min(passesAtA, comp.targetLaps);
      } else {
        currentLap = Math.min(Math.max(1, passesAtA), comp.targetLaps);
      }
    }

    // Elapsed times
    const totalElapsedTimeMs = lastPass && effectiveStartTime > 0 ? Math.max(0, lastPass.timestamp - effectiveStartTime) : 0;
    const totalElapsedFormatted = formatDuration(totalElapsedTimeMs);

    // Lap splits
    const lapSplits = calculateLapSplits(comp.bib, compRecords, checkpoints, raceStartTime);

    // Sequence validation & course cut (recorte) anomaly detection:
    // Verify athlete didn't jump forward over mandatory checkpoints in the same lap
    let hasCutCourse = false;
    let cutCourseReason: string | undefined = undefined;

    for (let lap = 1; lap <= Math.min(comp.targetLaps, Math.max(1, currentLap)); lap++) {
      const lapRecords = compRecords.filter((r) => r.lapNumber === lap);
      const passedCpIds = new Set(lapRecords.map((r) => r.checkpointId));

      sortedCheckpoints.forEach((cp, idx) => {
        if (!passedCpIds.has(cp.id)) {
          // If competitor passed a checkpoint subsequent to this one in the same or subsequent lap
          const hasPassedLaterInSameLap = sortedCheckpoints.slice(idx + 1).some((later) => passedCpIds.has(later.id));
          const hasPassedLaterLaps = compRecords.some((r) => r.lapNumber > lap);

          if (hasPassedLaterInSameLap || hasPassedLaterLaps) {
            hasCutCourse = true;
            const code = getCheckpointCode(cp, idx);
            cutCourseReason = `Omitió Punto ${code} (${cp.name}) en Vuelta ${lap}`;
          }
        }
      });
    }

    return {
      bib: comp.bib,
      competitor: comp,
      currentLap,
      completedLaps,
      targetLaps: comp.targetLaps,
      isComplete,
      lastCheckpoint,
      lastPass,
      totalPasses,
      totalElapsedTimeMs,
      totalElapsedFormatted,
      lapSplits,
      hasCutCourse,
      cutCourseReason,
      records: compRecords,
    };
  });

  const athletesByBib = new Map<number, ConsolidatedAthleteState>(
    athleteStates.map((st) => [st.bib, st])
  );

  return {
    athletes: athleteStates,
    athletesByBib,
    totalFinished: athleteStates.filter((a) => a.isComplete).length,
    totalOnCourse: athleteStates.filter((a) => !a.isComplete && a.totalPasses > 0).length,
    totalAnomalies: athleteStates.filter((a) => a.hasCutCourse).length,
    deduplicatedRecordsCount: cleanRecords.length,
  };
}
