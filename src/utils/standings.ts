/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  CategoryRule,
  Checkpoint,
  Competitor,
  PassRecord,
  RaceState,
  RaceStatus,
} from '../types/triathlon.ts';
import { getCheckpointCode, getStartCheckpoint } from './arbitration.ts';

export interface CompetitorStanding {
  rank: number;
  categoryRank: number;
  overallRank: number;
  competitor: Competitor;
  totalPasses: number;
  completedLaps: number;
  targetLaps: number;
  isComplete: boolean;
  lastPass?: PassRecord;
  lastCp?: Checkpoint;
  timeOfDayFormatted: string;
  elapsedTimeMs: number;
  elapsedTimeFormatted: string;
  gapToCategoryLeaderMs: number;
  gapToCategoryLeaderFormatted: string;
  gapToOverallLeaderMs: number;
  gapToOverallLeaderFormatted: string;
  averageLapTimeMs?: number;
  speedKmh?: number;
  status: RaceStatus;
}

export interface StandingsResult {
  standings: CompetitorStanding[];
  categoryLeader?: CompetitorStanding;
  overallLeader?: CompetitorStanding;
  totalFinished: number;
  totalOnCourse: number;
  totalDNS: number;
  categories: string[];
}

export function formatElapsedTime(ms: number, includeTenths = true): string {
  if (ms <= 0 || isNaN(ms)) return '00:00:00.0';
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const tenths = Math.floor((ms % 1000) / 100);

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (includeTenths) {
    return `${hh}:${mm}:${ss}.${tenths}`;
  }
  return `${hh}:${mm}:${ss}`;
}

export function formatGapTime(gapMs: number): string {
  if (gapMs <= 0 || isNaN(gapMs)) return 'LÍDER';
  const totalSeconds = Math.floor(gapMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const tenths = Math.floor((gapMs % 1000) / 100);

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (hours > 0) {
    const hh = String(hours).padStart(2, '0');
    return `+${hh}:${mm}:${ss}.${tenths}`;
  }
  return `+${mm}:${ss}.${tenths}`;
}

export function formatTOD(timestamp: number): string {
  if (!timestamp) return '--:--:--';
  const d = new Date(timestamp);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const tenths = Math.floor(d.getMilliseconds() / 100);
  return `${hh}:${mm}:${ss}.${tenths}`;
}

/**
 * Calculates current standings, ranks, times, and gaps for all competitors.
 */
export function calculateStandings(
  raceState: RaceState,
  categoryFilter = 'all',
  genderFilter: 'all' | 'M' | 'F' = 'all',
  searchQuery = ''
): StandingsResult {
  const { startTime, competitors, records, checkpoints, categories: catRules } = raceState;
  const effectiveStartTime = startTime || 0;

  const sortedCheckpoints = [...checkpoints].sort((a, b) => a.order - b.order);
  const finalCp = sortedCheckpoints[sortedCheckpoints.length - 1];
  const checkpointMap = new Map(checkpoints.map((cp) => [cp.id, cp]));

  // 1. Group records by bib
  const recordsByBib = new Map<number, PassRecord[]>();
  for (const r of records) {
    const arr = recordsByBib.get(r.bib) || [];
    arr.push(r);
    recordsByBib.set(r.bib, arr);
  }

  // 2. Pre-calculate metrics for each competitor
  interface RawCompStanding {
    competitor: Competitor;
    totalPasses: number;
    completedLaps: number;
    targetLaps: number;
    isComplete: boolean;
    lastPass?: PassRecord;
    lastCp?: Checkpoint;
    lastCpOrder: number;
    timeOfDayFormatted: string;
    elapsedTimeMs: number;
    elapsedTimeFormatted: string;
    averageLapTimeMs?: number;
    speedKmh?: number;
    status: RaceStatus;
  }

  const rawList: RawCompStanding[] = competitors.map((comp) => {
    const compRecords = (recordsByBib.get(comp.bib) || []).sort(
      (a, b) => a.timestamp - b.timestamp
    );
    const totalPasses = compRecords.length;
    const lastPass = totalPasses > 0 ? compRecords[totalPasses - 1] : undefined;
    const lastCp = lastPass ? checkpointMap.get(lastPass.checkpointId) : undefined;
    const lastCpOrder = lastCp ? lastCp.order : 0;

    const startCp = getStartCheckpoint(checkpoints);
    const startCpId = startCp ? startCp.id : sortedCheckpoints[0]?.id || 'cp-1';

    // Completed laps: number of times returned to Point A after initial start
    const passesAtA = compRecords.filter((r) => r.checkpointId === startCpId).length;
    const completedLaps = Math.max(0, passesAtA - 1);

    const isComplete = completedLaps >= comp.targetLaps;
    let status = comp.status;
    if (isComplete && status === 'active') {
      status = 'finished';
    }

    const elapsedTimeMs =
      lastPass && effectiveStartTime > 0
        ? Math.max(0, lastPass.timestamp - effectiveStartTime)
        : 0;

    const elapsedTimeFormatted =
      totalPasses > 0 && effectiveStartTime > 0
        ? formatElapsedTime(elapsedTimeMs)
        : '--:--:--';

    const timeOfDayFormatted = lastPass ? formatTOD(lastPass.timestamp) : '--:--:--';

    // Speed calculation if distance is available
    let speedKmh: number | undefined;
    if (elapsedTimeMs > 0 && lastCp) {
      const catRule = catRules.find((c) => c.name === comp.category);
      const lapDist = catRule ? catRule.distanceKm / (catRule.totalLaps || 1) : 10;
      const totalKmEstimated = (completedLaps * lapDist) + (lastCp.km || 0);
      const hours = elapsedTimeMs / (1000 * 3600);
      if (hours > 0 && totalKmEstimated > 0) {
        speedKmh = Math.round((totalKmEstimated / hours) * 10) / 10;
      }
    }

    return {
      competitor: comp,
      totalPasses,
      completedLaps,
      targetLaps: comp.targetLaps,
      isComplete,
      lastPass,
      lastCp,
      lastCpOrder,
      timeOfDayFormatted,
      elapsedTimeMs,
      elapsedTimeFormatted,
      speedKmh,
      status,
    };
  });

  // 3. Sorting comparator
  const sortFn = (a: RawCompStanding, b: RawCompStanding) => {
    // 1. Finished athletes come first, ordered by total elapsed time
    if (a.isComplete && !b.isComplete) return -1;
    if (!a.isComplete && b.isComplete) return 1;
    if (a.isComplete && b.isComplete) {
      return a.elapsedTimeMs - b.elapsedTimeMs;
    }

    // 2. Active athletes with passes:
    const aHasPass = a.totalPasses > 0;
    const bHasPass = b.totalPasses > 0;
    if (aHasPass && !bHasPass) return -1;
    if (!aHasPass && bHasPass) return 1;

    if (aHasPass && bHasPass) {
      // More completed laps first
      if (a.completedLaps !== b.completedLaps) {
        return b.completedLaps - a.completedLaps;
      }
      // Same lap: higher checkpoint order first
      if (a.lastCpOrder !== b.lastCpOrder) {
        return b.lastCpOrder - a.lastCpOrder;
      }
      // Same progress: lower elapsed time first
      return a.elapsedTimeMs - b.elapsedTimeMs;
    }

    // 3. Unstarted athletes ordered by bib
    return a.competitor.bib - b.competitor.bib;
  };

  // 4. Overall ranking calculation
  const overallSorted = [...rawList].sort(sortFn);
  const overallRanks = new Map<number, number>();
  let oRank = 1;
  for (const item of overallSorted) {
    overallRanks.set(item.competitor.bib, oRank++);
  }

  // Overall leader is the first sorted athlete who has at least one pass
  const overallLeaderRaw = overallSorted.find((c) => c.totalPasses > 0);

  // 5. Category ranking calculation
  const categoryLeadersRaw = new Map<string, RawCompStanding>();
  const categoryRanks = new Map<number, number>();

  const categoriesSet = new Set<string>();
  for (const item of rawList) {
    if (item.competitor.category) {
      categoriesSet.add(item.competitor.category);
    }
  }

  for (const catName of categoriesSet) {
    const inCat = rawList.filter((c) => c.competitor.category === catName).sort(sortFn);
    let cRank = 1;
    for (const item of inCat) {
      categoryRanks.set(item.competitor.bib, cRank++);
    }
    const catLeader = inCat.find((c) => c.totalPasses > 0);
    if (catLeader) {
      categoryLeadersRaw.set(catName, catLeader);
    }
  }

  // 6. Build final CompetitorStanding items with gap calculations
  const allStandings: CompetitorStanding[] = overallSorted.map((item) => {
    const bib = item.competitor.bib;
    const catLeader = categoryLeadersRaw.get(item.competitor.category);
    const oLeader = overallLeaderRaw;

    let gapToCategoryLeaderMs = 0;
    let gapToCategoryLeaderFormatted = '--';

    if (item.totalPasses > 0 && catLeader) {
      if (item.competitor.bib === catLeader.competitor.bib) {
        gapToCategoryLeaderFormatted = 'LÍDER';
      } else {
        const lapDiff = catLeader.completedLaps - item.completedLaps;
        if (lapDiff > 0) {
          const timeDiff = Math.max(0, item.elapsedTimeMs - catLeader.elapsedTimeMs);
          gapToCategoryLeaderFormatted = `+${lapDiff} vta (${formatGapTime(timeDiff)})`;
          gapToCategoryLeaderMs = timeDiff;
        } else {
          const diffMs = Math.max(0, item.elapsedTimeMs - catLeader.elapsedTimeMs);
          gapToCategoryLeaderMs = diffMs;
          gapToCategoryLeaderFormatted = formatGapTime(diffMs);
        }
      }
    }

    let gapToOverallLeaderMs = 0;
    let gapToOverallLeaderFormatted = '--';

    if (item.totalPasses > 0 && oLeader) {
      if (item.competitor.bib === oLeader.competitor.bib) {
        gapToOverallLeaderFormatted = 'LÍDER';
      } else {
        const lapDiff = oLeader.completedLaps - item.completedLaps;
        if (lapDiff > 0) {
          const timeDiff = Math.max(0, item.elapsedTimeMs - oLeader.elapsedTimeMs);
          gapToOverallLeaderFormatted = `+${lapDiff} vta (${formatGapTime(timeDiff)})`;
          gapToOverallLeaderMs = timeDiff;
        } else {
          const diffMs = Math.max(0, item.elapsedTimeMs - oLeader.elapsedTimeMs);
          gapToOverallLeaderMs = diffMs;
          gapToOverallLeaderFormatted = formatGapTime(diffMs);
        }
      }
    }

    return {
      rank: 0, // Assigned after filtering
      categoryRank: categoryRanks.get(bib) || 0,
      overallRank: overallRanks.get(bib) || 0,
      competitor: item.competitor,
      totalPasses: item.totalPasses,
      completedLaps: item.completedLaps,
      targetLaps: item.targetLaps,
      isComplete: item.isComplete,
      lastPass: item.lastPass,
      lastCp: item.lastCp,
      timeOfDayFormatted: item.timeOfDayFormatted,
      elapsedTimeMs: item.elapsedTimeMs,
      elapsedTimeFormatted: item.elapsedTimeFormatted,
      gapToCategoryLeaderMs,
      gapToCategoryLeaderFormatted,
      gapToOverallLeaderMs,
      gapToOverallLeaderFormatted,
      averageLapTimeMs: item.averageLapTimeMs,
      speedKmh: item.speedKmh,
      status: item.status,
    };
  });

  // 7. Apply active filters
  let filtered = allStandings;

  if (categoryFilter && categoryFilter !== 'all') {
    filtered = filtered.filter((s) => s.competitor.category === categoryFilter);
  }

  if (genderFilter && genderFilter !== 'all') {
    filtered = filtered.filter((s) => s.competitor.gender === genderFilter);
  }

  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase().trim();
    filtered = filtered.filter(
      (s) =>
        s.competitor.bib.toString().includes(q) ||
        s.competitor.name.toLowerCase().includes(q) ||
        (s.competitor.club && s.competitor.club.toLowerCase().includes(q))
    );
  }

  // Assign visible rank in this filtered view
  filtered = filtered.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));

  // Identify visible category and overall leader
  const catLeaderItem = filtered.find(
    (s) =>
      categoryLeadersRaw.has(s.competitor.category) &&
      categoryLeadersRaw.get(s.competitor.category)?.competitor.bib === s.competitor.bib
  );

  const overallLeaderItem = allStandings.find(
    (s) => overallLeaderRaw && s.competitor.bib === overallLeaderRaw.competitor.bib
  );

  const totalFinished = rawList.filter((r) => r.isComplete).length;
  const totalOnCourse = rawList.filter((r) => r.totalPasses > 0 && !r.isComplete).length;
  const totalDNS = rawList.filter((r) => r.totalPasses === 0).length;

  return {
    standings: filtered,
    categoryLeader: catLeaderItem,
    overallLeader: overallLeaderItem,
    totalFinished,
    totalOnCourse,
    totalDNS,
    categories: Array.from(categoriesSet).sort(),
  };
}

/**
 * Exports standings to a standard CSV report for race directors and federation timing.
 */
export function exportStandingsCSV(
  standings: CompetitorStanding[],
  raceName: string,
  raceDate: string
): string {
  const headers = [
    'Pos',
    'Dorsal',
    'Nombre',
    'Categoria',
    'Genero',
    'Club',
    'Vueltas Completadas',
    'Vueltas Objetivo',
    'Ultimo Checkpoint',
    'Hora de Cruce (TOD)',
    'Tiempo Total (Elapsed)',
    'Diferencia Categoria',
    'Diferencia General',
    'Velocidad Estimada (km/h)',
    'Estado',
  ];

  const rows = standings.map((s) => [
    s.rank,
    s.competitor.bib,
    `"${s.competitor.name}"`,
    `"${s.competitor.category}"`,
    s.competitor.gender,
    `"${s.competitor.club || ''}"`,
    s.completedLaps,
    s.targetLaps,
    `"${s.lastCp ? `Punto ${getCheckpointCode(s.lastCp)} - ${s.lastCp.name}` : ''}"`,
    s.timeOfDayFormatted,
    s.elapsedTimeFormatted,
    `"${s.gapToCategoryLeaderFormatted}"`,
    `"${s.gapToOverallLeaderFormatted}"`,
    s.speedKmh ? `${s.speedKmh} km/h` : '',
    s.status === 'finished' ? 'Finalizado' : s.totalPasses > 0 ? 'En Circuito' : 'Sin Iniciar',
  ]);

  const metaHeader = [
    `# Reporte Oficial de Clasificacion y Tiempos - TriJuez Ciclismo`,
    `# Evento: ${raceName}`,
    `# Fecha: ${raceDate}`,
    `# Generado: ${new Date().toLocaleString()}`,
    '',
  ].join('\n');

  return (
    metaHeader +
    [headers.join(','), ...rows.map((row) => row.join(','))].join('\n')
  );
}
