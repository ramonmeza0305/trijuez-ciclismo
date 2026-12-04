/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Download,
  Search,
  CheckCircle,
  AlertTriangle,
  XCircle,
  User,
  Clock,
  Printer,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { Competitor, PassRecord, RaceState } from '../types/triathlon.ts';
import {
  computeCompetitorProgress,
  generateRaceReportCSV,
  getCheckpointCode,
  getStartCheckpoint,
} from '../utils/arbitration.ts';
import { formatElapsedTime } from '../utils/standings.ts';
import { CheckpointBadge } from './CheckpointBadge.tsx';

interface ArbitrationMatrixViewProps {
  raceState: RaceState;
  recordPass: (bib: number, checkpointIdOverride?: string, options?: { hasSequenceCut?: boolean; cutWarning?: string }) => void;
  deleteRecord: (recordId: string) => void;
  updateCompetitor: (competitor: Competitor) => void;
}

export const ArbitrationMatrixView: React.FC<ArbitrationMatrixViewProps> = ({
  raceState,
  recordPass,
  deleteRecord,
  updateCompetitor,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'all' | 'anomalies' | 'completed' | 'active'>('all');
  const [inspectingCompetitor, setInspectingCompetitor] = useState<Competitor | null>(null);
  const [recordToDelete, setRecordToDelete] = useState<PassRecord | null>(null);

  // Sorted checkpoints in logical order
  const sortedCheckpoints = useMemo(() => {
    return [...raceState.checkpoints].sort((a, b) => a.order - b.order);
  }, [raceState.checkpoints]);

  const startCp = useMemo(() => {
    return getStartCheckpoint(raceState.checkpoints) || sortedCheckpoints[0];
  }, [raceState.checkpoints, sortedCheckpoints]);

  // Compute progress for all competitors
  const competitorsProgress = useMemo(() => {
    return raceState.competitors.map((comp) => {
      return computeCompetitorProgress(comp, raceState.records, sortedCheckpoints);
    });
  }, [raceState.competitors, raceState.records, sortedCheckpoints]);

  // Summary counts
  const totalCompetitors = raceState.competitors.length;
  const completedCount = competitorsProgress.filter((p) => p.isComplete).length;
  const anomaliesCount = competitorsProgress.filter((p) => p.hasSkippedCheckpoint).length;
  const activeCount = competitorsProgress.filter((p) => !p.isComplete && p.competitor.status === 'active').length;

  // Filtered progress items
  const filteredProgress = useMemo(() => {
    return competitorsProgress.filter((p) => {
      // Category filter
      if (selectedCategory !== 'all' && p.competitor.category !== selectedCategory) {
        return false;
      }
      // Status filter
      if (selectedStatusFilter === 'anomalies' && !p.hasSkippedCheckpoint) {
        return false;
      }
      if (selectedStatusFilter === 'completed' && !p.isComplete) {
        return false;
      }
      if (selectedStatusFilter === 'active' && (p.isComplete || p.competitor.status !== 'active')) {
        return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesBib = String(p.competitor.bib).includes(query);
        const matchesName = p.competitor.name.toLowerCase().includes(query);
        const matchesClub = (p.competitor.club || '').toLowerCase().includes(query);
        if (!matchesBib && !matchesName && !matchesClub) return false;
      }
      return true;
    });
  }, [competitorsProgress, selectedCategory, selectedStatusFilter, searchQuery]);

  // Max laps among filtered competitors to render columns dynamically
  const maxLapsToRender = useMemo(() => {
    if (filteredProgress.length === 0) return 4;
    return Math.max(1, ...filteredProgress.map((p) => p.competitor.targetLaps));
  }, [filteredProgress]);

  // CSV download trigger
  const handleDownloadCSV = () => {
    const csvData = generateRaceReportCSV(raceState);
    const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Arbitraje_Ciclismo_${raceState.raceDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 md:py-6">
      {/* Title & Action Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Hoja de Control y Arbitraje de Ciclismo
            </h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-mono-numbers">
              {raceState.records.length} pasos auditados
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Reemplazo digital oficial de la tabla de papel para corroborar pasos por checkpoint y cumplimiento de vueltas reglamentarias.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handlePrint}
            className="px-3 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors flex items-center gap-1.5"
            title="Imprimir o generar PDF de la hoja de control"
          >
            <Printer className="w-4 h-4 text-slate-400" />
            <span className="hidden sm:inline">Imprimir Planilla</span>
          </button>

          <button
            onClick={handleDownloadCSV}
            className="px-4 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg transition-colors flex items-center gap-1.5 shadow-md shadow-emerald-500/20"
          >
            <Download className="w-4 h-4" />
            <span>Exportar CSV Oficial</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-5">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 sm:p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            Inscritos en Ciclismo
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono-numbers mt-1">
            {totalCompetitors}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Atletas registrados</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 sm:p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            En Ruta Actualmente
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-blue-400 font-mono-numbers mt-1">
            {activeCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Pedaleando en el circuito</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 sm:p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            Vueltas Completas
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-emerald-400 font-mono-numbers mt-1">
            {completedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Listos para Transición 2 (T2)</div>
        </div>

        <div className={`rounded-xl p-3 sm:p-4 border ${
          anomaliesCount > 0
            ? 'bg-amber-950/30 border-amber-500/40 text-amber-300'
            : 'bg-slate-900 border-slate-800 text-slate-300'
        }`}>
          <div className="text-[11px] uppercase tracking-wider font-semibold">
            Alertas de Omisión
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono-numbers mt-1 text-amber-400">
            {anomaliesCount}
          </div>
          <div className="text-[11px] opacity-80 mt-0.5">Checkpoints o vueltas saltadas</div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 mb-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between shadow-lg">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por dorsal, nombre o club..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        {/* Category Buttons */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              selectedCategory === 'all'
                ? 'bg-emerald-500 text-slate-950 font-bold'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Todas
          </button>
          {raceState.categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.name)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                selectedCategory === cat.name
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {cat.name} ({cat.totalLaps}V)
            </button>
          ))}
        </div>

        {/* Status filter segmented control */}
        <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
          <button
            onClick={() => setSelectedStatusFilter('all')}
            className={`px-2.5 py-1 rounded-lg transition-colors ${
              selectedStatusFilter === 'all' ? 'bg-slate-800 text-white font-bold' : 'text-slate-400'
            }`}
          >
            Todos
          </button>
          <button
            onClick={() => setSelectedStatusFilter('anomalies')}
            className={`px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 ${
              selectedStatusFilter === 'anomalies'
                ? 'bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30'
                : 'text-slate-400'
            }`}
          >
            <AlertTriangle className="w-3 h-3 text-amber-400" />
            <span>Alertas ({anomaliesCount})</span>
          </button>
          <button
            onClick={() => setSelectedStatusFilter('completed')}
            className={`px-2.5 py-1 rounded-lg transition-colors ${
              selectedStatusFilter === 'completed' ? 'bg-slate-800 text-white font-bold' : 'text-slate-400'
            }`}
          >
            Completados
          </button>
        </div>
      </div>

      {/* Digital Arbitration Matrix Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-950/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider text-[11px] font-semibold">
                <th className="p-3 sticky left-0 bg-slate-950 z-20">Dorsal</th>
                <th className="p-3 sticky left-14 bg-slate-950 z-20 min-w-[160px]">Atleta & Club</th>
                <th className="p-3 whitespace-nowrap">Categoría</th>
                <th className="p-3 text-center whitespace-nowrap">Vueltas</th>
                
                {/* Dynamically grouped columns for each Lap and Checkpoint */}
                {Array.from({ length: maxLapsToRender }).map((_, lapIdx) => {
                  const lapNum = lapIdx + 1;
                  return sortedCheckpoints.map((cp, cpIdx) => (
                    <th
                      key={`${cp.id}-lap-${lapNum}`}
                      className="p-1.5 text-center border-l border-slate-800/60 whitespace-nowrap"
                      title={`Vuelta ${lapNum} · Punto ${getCheckpointCode(cp, cpIdx)}: ${cp.name} (Km ${cp.km.toFixed(1)})`}
                    >
                      <div className="flex flex-col items-center justify-center gap-0.5">
                        <CheckpointBadge checkpoint={cp} index={cpIdx} size="xs" />
                        <span className="text-[9px] text-slate-400 font-mono font-bold">V{lapNum}</span>
                      </div>
                    </th>
                  ));
                })}

                {/* Dedicated Meta Final (Point A) Column */}
                <th
                  className="p-2 text-center border-l-2 border-emerald-500/50 bg-emerald-950/20 text-emerald-300 whitespace-nowrap"
                  title="Meta Final: Llegada a Punto A tras cumplir todas las vueltas reglamentarias"
                >
                  <div className="flex flex-col items-center justify-center gap-0.5">
                    <span className="text-xs">🏁</span>
                    <span className="text-[10px] font-extrabold uppercase text-emerald-400 tracking-wider">Meta (A)</span>
                  </div>
                </th>

                <th className="p-3 text-center sticky right-0 bg-slate-950 z-20">Estado</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {filteredProgress.length === 0 ? (
                <tr>
                  <td colSpan={6 + maxLapsToRender * sortedCheckpoints.length} className="p-8 text-center text-slate-500">
                    No se encontraron competidores con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filteredProgress.map((prog) => {
                  const { competitor, completedLaps, isComplete, hasSkippedCheckpoint, records } = prog;
                  const progressPct = Math.min(100, Math.round((completedLaps / competitor.targetLaps) * 100));
                  const startCpId = startCp?.id || sortedCheckpoints[0]?.id;
                  const compPassesAtA = records.filter((r) => r.checkpointId === startCpId);
                  const finalArrivalAtA = compPassesAtA[competitor.targetLaps];

                  return (
                    <tr
                      key={competitor.id}
                      onClick={() => setInspectingCompetitor(competitor)}
                      className={`hover:bg-slate-800/50 transition-colors cursor-pointer group ${
                        hasSkippedCheckpoint ? 'bg-amber-950/10' : ''
                      }`}
                    >
                      {/* Dorsal */}
                      <td className="p-3 sticky left-0 bg-slate-900 group-hover:bg-slate-800/80 z-10 font-bold text-white font-mono-numbers text-sm">
                        <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
                          #{competitor.bib}
                        </span>
                      </td>

                      {/* Atleta */}
                      <td className="p-3 sticky left-14 bg-slate-900 group-hover:bg-slate-800/80 z-10">
                        <div className="font-bold text-slate-100 group-hover:text-emerald-400 transition-colors">
                          {competitor.name}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate max-w-[150px]">
                          {competitor.club || 'Sin club'} · {competitor.gender === 'M' ? 'Varonil' : 'Femenil'}
                        </div>
                      </td>

                      {/* Categoría */}
                      <td className="p-3 whitespace-nowrap text-xs text-slate-300">
                        {competitor.category}
                      </td>

                      {/* Vueltas indicator */}
                      <td className="p-3 text-center whitespace-nowrap">
                        <div className="font-mono-numbers font-bold text-xs">
                          <span className={isComplete ? 'text-emerald-400' : 'text-white'}>
                            {completedLaps}
                          </span>
                          <span className="text-slate-500">/{competitor.targetLaps}</span>
                        </div>
                        {/* Mini progress bar */}
                        <div className="w-16 h-1.5 bg-slate-800 rounded-full mx-auto mt-1 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isComplete ? 'bg-emerald-400' : 'bg-blue-500'
                            }`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </td>

                      {/* Dynamically render checkpoint cells for each lap */}
                      {Array.from({ length: maxLapsToRender }).map((_, lapIdx) => {
                        const lapNum = lapIdx + 1;
                        const isBeyondTarget = lapNum > competitor.targetLaps;

                        return sortedCheckpoints.map((cp) => {
                          if (isBeyondTarget) {
                            return (
                              <td
                                key={`${cp.id}-lap-${lapNum}`}
                                className="p-2 text-center border-l border-slate-800/40 bg-slate-950/40 text-slate-700 text-[10px]"
                              >
                                —
                              </td>
                            );
                          }

                          // Check if recorded: for Point A, index lapNum-1; for others, by lapNumber
                          const isStartCp = cp.id === startCpId;
                          const pass = isStartCp
                            ? compPassesAtA[lapNum - 1]
                            : records.find((r) => r.checkpointId === cp.id && r.lapNumber === lapNum);

                          return (
                            <td
                              key={`${cp.id}-lap-${lapNum}`}
                              className="p-2 text-center border-l border-slate-800/40 font-mono-numbers"
                            >
                              {pass ? (
                                <div
                                  className={`inline-flex flex-col items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    pass.hasSequenceCut
                                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/50'
                                      : pass.flagged
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  }`}
                                  title={`${pass.hasSequenceCut ? `🚨 ALERTA DE RECORTE: ${pass.cutWarning || 'Salto de checkpoint previo'}\n` : ''}Hora de cruce: ${pass.timeFormatted}${
                                    raceState.startTime
                                      ? ` (+${formatElapsedTime(pass.timestamp - raceState.startTime, false)})`
                                      : ''
                                  } · ${pass.judgeName || 'Juez'}`}
                                >
                                  <span className="text-[9px]">{pass.timeFormatted.split('.')[0]}</span>
                                  {pass.hasSequenceCut ? (
                                    <AlertTriangle className="w-3 h-3 text-rose-400 mt-0.5" />
                                  ) : (
                                    <CheckCircle className="w-3 h-3 text-emerald-400 mt-0.5" />
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-600 text-xs">·</span>
                              )}
                            </td>
                          );
                        });
                      })}

                      {/* Meta Final (A) Column */}
                      <td className="p-2 text-center border-l-2 border-emerald-500/50 bg-emerald-950/10 font-mono-numbers">
                        {finalArrivalAtA ? (
                          <div
                            className="inline-flex flex-col items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            title={`Llegada a Meta: ${finalArrivalAtA.timeFormatted}${
                              raceState.startTime
                                ? ` (+${formatElapsedTime(finalArrivalAtA.timestamp - raceState.startTime, false)})`
                                : ''
                            } · ${finalArrivalAtA.judgeName || 'Juez Meta'}`}
                          >
                            <span className="text-[9px]">{finalArrivalAtA.timeFormatted.split('.')[0]}</span>
                            <div className="flex items-center gap-0.5 mt-0.5 text-emerald-400 text-[9px]">
                              <span>🏁</span>
                              <span>Meta</span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-600 text-xs">·</span>
                        )}
                      </td>

                      {/* Estado */}
                      <td className="p-3 text-center sticky right-0 bg-slate-900 group-hover:bg-slate-800/80 z-10 whitespace-nowrap">
                        {isComplete ? (
                          <span className="px-2.5 py-1 rounded-md text-[10px] font-extrabold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            Completado
                          </span>
                        ) : competitor.status === 'dnf' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-500/20 text-rose-300">
                            DNF
                          </span>
                        ) : competitor.status === 'dsq' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-500/20 text-rose-300">
                            DSQ
                          </span>
                        ) : hasSkippedCheckpoint || records.some((r) => r.hasSequenceCut) ? (
                          <span className="px-2 py-1 rounded-md text-[10px] font-bold uppercase bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center justify-center gap-1" title="Atleta con alerta de recorte o salto de checkpoint">
                            <AlertTriangle className="w-3 h-3 text-rose-400" />
                            <span>Recorte</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium text-blue-400 bg-blue-500/10">
                            En Ruta (V{Math.min(completedLaps + 1, competitor.targetLaps)})
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Athlete Detail Inspection Drawer */}
      {inspectingCompetitor && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between mb-4 pb-3 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-extrabold text-white font-mono-numbers">
                    #{inspectingCompetitor.bib}
                  </span>
                  <span className="text-lg font-bold text-slate-100">
                    {inspectingCompetitor.name}
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {inspectingCompetitor.category} · {inspectingCompetitor.club || 'Sin Club'}
                </div>
              </div>
              <button
                onClick={() => setInspectingCompetitor(null)}
                className="text-slate-400 hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            {/* Competitor status controls */}
            <div className="mb-4 bg-slate-950 p-3 rounded-xl border border-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">Estado de Carrera:</span>
              <div className="flex items-center gap-1.5">
                {(['active', 'finished', 'dnf', 'dsq'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => {
                      updateCompetitor({ ...inspectingCompetitor, status: st });
                      setInspectingCompetitor({ ...inspectingCompetitor, status: st });
                    }}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg uppercase transition-colors ${
                      inspectingCompetitor.status === st
                        ? st === 'active'
                          ? 'bg-blue-500 text-white'
                          : st === 'finished'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-rose-500 text-white'
                        : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Passes Chronological Timeline */}
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              Historial Cronológico de Pasos
            </h4>

            {(() => {
              const compRecords = raceState.records
                .filter((r) => r.bib === inspectingCompetitor.bib)
                .sort((a, b) => a.timestamp - b.timestamp);

              if (compRecords.length === 0) {
                return (
                  <div className="text-xs text-slate-500 py-4 text-center">
                    No se han registrado pasos para este competidor aún.
                  </div>
                );
              }

              return (
                <div className="space-y-2 mb-4">
                  {compRecords.map((r, index) => {
                    const cp = raceState.checkpoints.find((c) => c.id === r.checkpointId);
                    return (
                      <div
                        key={r.id}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <CheckpointBadge checkpoint={cp} size="sm" />
                          <div>
                            <div className="font-bold text-white">
                              {cp ? cp.name : r.checkpointId}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {(() => {
                                const startCpId = startCp?.id || raceState.checkpoints[0]?.id;
                                if (r.checkpointId === startCpId) {
                                  const passesBefore = compRecords.slice(0, index + 1).filter((rec) => rec.checkpointId === startCpId).length;
                                  if (passesBefore === 1) return 'Vuelta 1 (Salida T1)';
                                  if (passesBefore > inspectingCompetitor.targetLaps) return `🏁 META FINAL (Completa Vuelta ${inspectingCompetitor.targetLaps})`;
                                  return `Vuelta ${passesBefore} (Completa Vuelta ${passesBefore - 1})`;
                                }
                                return `Vuelta ${r.lapNumber} en curso`;
                              })()} · Juez: {r.judgeName || 'Ruta'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-mono-numbers text-emerald-400 font-semibold">
                            {r.timeFormatted}
                          </span>
                          <button
                            onClick={() => setRecordToDelete(r)}
                            className="text-slate-500 hover:text-rose-400 p-1 transition-colors"
                            title="Eliminar registro de paso"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {/* Manual Quick Add Pass at any checkpoint */}
            <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800">
              <div className="text-[11px] font-semibold text-slate-300 mb-2">
                Añadir Paso Manual (Juez Árbitro):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {raceState.checkpoints.map((cp, idx) => (
                  <button
                    key={cp.id}
                    onClick={() => {
                      recordPass(inspectingCompetitor.bib, cp.id);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-200 transition-colors flex items-center gap-1.5"
                  >
                    <span>+</span>
                    <CheckpointBadge checkpoint={cp} index={idx} size="xs" />
                    <span className="font-mono text-[11px]">Km {cp.km.toFixed(1)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setInspectingCompetitor(null)}
                className="px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App Modal Confirm Delete Record */}
      {recordToDelete && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-sm w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-2">
              ¿Eliminar marca de paso?
            </h3>
            <p className="text-xs text-slate-300 mb-5 leading-relaxed">
              ¿Deseas anular el registro de paso de las <strong>{recordToDelete.timeFormatted}</strong> para el dorsal <strong>#{recordToDelete.bib}</strong> en la vuelta {recordToDelete.lapNumber}?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setRecordToDelete(null)}
                className="px-3.5 py-1.5 text-xs text-slate-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  deleteRecord(recordToDelete.id);
                  setRecordToDelete(null);
                }}
                className="px-4 py-2 text-xs font-bold bg-rose-500 hover:bg-rose-400 text-white rounded-lg transition-colors"
              >
                Eliminar Registro
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
