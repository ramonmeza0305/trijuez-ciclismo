/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Trophy,
  Medal,
  Clock,
  Download,
  Search,
  Filter,
  Users,
  CheckCircle2,
  Timer,
  Play,
  ArrowUpRight,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';
import { RaceState } from '../types/triathlon.ts';
import {
  calculateStandings,
  exportStandingsCSV,
  CompetitorStanding,
} from '../utils/standings.ts';
import { CheckpointBadge } from './CheckpointBadge.tsx';

interface StandingsViewProps {
  raceState: RaceState;
  onOpenStartTimeModal: () => void;
}

export const StandingsView: React.FC<StandingsViewProps> = ({
  raceState,
  onOpenStartTimeModal,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedGender, setSelectedGender] = useState<'all' | 'M' | 'F'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Calculate standings with gaps and ranks
  const standingsData = useMemo(() => {
    return calculateStandings(
      raceState,
      selectedCategory,
      selectedGender,
      searchQuery
    );
  }, [raceState, selectedCategory, selectedGender, searchQuery]);

  const {
    standings,
    categoryLeader,
    overallLeader,
    totalFinished,
    totalOnCourse,
    totalDNS,
    categories,
  } = standingsData;

  const handleExportCSV = () => {
    const csv = exportStandingsCSV(
      standings,
      raceState.raceName,
      raceState.raceDate
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = raceState.raceName.replace(/[^a-zA-Z0-9]/g, '_');
    link.href = url;
    link.download = `Clasificacion_${safeName}_${raceState.raceDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const isRaceStarted = Boolean(raceState.startTime);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Race Not Started Warning Banner */}
      {!isRaceStarted && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-950/70 border border-amber-500/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <Timer className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                Hora de Salida Oficial Pendiente
              </h3>
              <p className="text-xs text-amber-200">
                La carrera aún no tiene hora de inicio oficial registrada. Los tiempos transcurridos y brechas se calcularán a partir del disparo.
              </p>
            </div>
          </div>
          <button
            onClick={onOpenStartTimeModal}
            className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-xl transition-all shadow-md shadow-emerald-500/20 flex items-center gap-2 shrink-0"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>Fijar Hora / Dar Salida Oficial</span>
          </button>
        </div>
      )}

      {/* Top Header Strip: Title, Stats, and CSV Export */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                Clasificación & Tiempos en Vivo
              </h1>
              <p className="text-xs text-slate-400">
                Orden oficial por vueltas, hora de paso y diferencia de tiempo respecto al 1er lugar
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={onOpenStartTimeModal}
            className="px-3 py-2 text-xs font-semibold rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors flex items-center gap-1.5"
            title="Ajustar o consultar hora oficial de salida"
          >
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            <span>Control de Salida</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="px-3.5 py-2 text-xs font-bold rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors flex items-center gap-1.5 shadow-sm shadow-emerald-500/20"
            title="Descargar reporte oficial de tiempos y diferencias en formato CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {/* Metric Cards Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              En Circuito
            </span>
            <span className="text-xl sm:text-2xl font-black text-white font-mono tabular-nums">
              {totalOnCourse}
            </span>
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Finalizados
            </span>
            <span className="text-xl sm:text-2xl font-black text-emerald-400 font-mono tabular-nums">
              {totalFinished}
            </span>
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400 shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Sin Iniciar
            </span>
            <span className="text-xl sm:text-2xl font-black text-slate-400 font-mono tabular-nums">
              {totalDNS}
            </span>
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Líder General
            </span>
            <span className="text-xs sm:text-sm font-bold text-amber-300 truncate block">
              {overallLeader
                ? `#${overallLeader.competitor.bib} ${overallLeader.competitor.name}`
                : 'Sin registros aún'}
            </span>
            {overallLeader && (
              <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                {overallLeader.elapsedTimeFormatted}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Category Tabs (Segmented Control) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 custom-scrollbar">
            <span className="text-xs font-semibold text-slate-400 mr-1 shrink-0 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" />
              <span>Categoría:</span>
            </span>
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Todas ({raceState.competitors.length})
            </button>
            {categories.map((catName) => {
              const count = raceState.competitors.filter((c) => c.category === catName).length;
              const rule = raceState.categories.find((c) => c.name === catName);
              const isActive = selectedCategory === catName;
              return (
                <button
                  key={catName}
                  onClick={() => setSelectedCategory(catName)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-emerald-500 text-slate-950 shadow-sm'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {rule?.color && (
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: rule.color }}
                    />
                  )}
                  <span>{catName}</span>
                  <span className="text-[10px] opacity-75 font-mono tabular-nums">({count})</span>
                </button>
              );
            })}
          </div>

          {/* Search Box and Gender Filter */}
          <div className="flex items-center gap-2">
            {/* Gender Toggle */}
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 shrink-0 text-xs">
              <button
                onClick={() => setSelectedGender('all')}
                className={`px-2 py-1 rounded font-medium transition-colors ${
                  selectedGender === 'all'
                    ? 'bg-slate-800 text-white font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Todos
              </button>
              <button
                onClick={() => setSelectedGender('M')}
                className={`px-2 py-1 rounded font-medium transition-colors ${
                  selectedGender === 'M'
                    ? 'bg-blue-500/20 text-blue-300 font-bold border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Varonil
              </button>
              <button
                onClick={() => setSelectedGender('F')}
                className={`px-2 py-1 rounded font-medium transition-colors ${
                  selectedGender === 'F'
                    ? 'bg-rose-500/20 text-rose-300 font-bold border border-rose-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Femenil
              </button>
            </div>

            {/* Search Input */}
            <div className="relative flex-1 sm:w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por dorsal o nombre..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Standings Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-200">
            <thead className="bg-slate-950/80 border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 select-none">
              <tr>
                <th className="py-3 px-3.5 text-center w-14">Pos</th>
                <th className="py-3 px-3 text-center w-16">Dorsal</th>
                <th className="py-3 px-3.5 min-w-[180px]">Atleta / Club</th>
                <th className="py-3 px-3 min-w-[130px]">Categoría</th>
                <th className="py-3 px-3 text-center min-w-[110px]">Progreso</th>
                <th className="py-3 px-3 min-w-[160px]">Último Checkpoint</th>
                <th className="py-3 px-3 font-mono tabular-nums min-w-[110px]">Hora Cruce</th>
                <th className="py-3 px-3 font-mono tabular-nums min-w-[120px] text-emerald-400">
                  Tiempo Total
                </th>
                <th className="py-3 px-3 font-mono tabular-nums min-w-[130px] text-amber-300">
                  Dif. Categoría
                </th>
                <th className="py-3 px-3 font-mono tabular-nums min-w-[130px] text-slate-400">
                  Dif. General
                </th>
                <th className="py-3 px-3 text-center min-w-[90px]">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-sans">
              {standings.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-500 text-xs">
                    No se encontraron atletas con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                standings.map((s) => {
                  const isTop1 = s.rank === 1;
                  const isTop2 = s.rank === 2;
                  const isTop3 = s.rank === 3;
                  const isCatLeader = s.gapToCategoryLeaderFormatted === 'LÍDER';

                  return (
                    <tr
                      key={s.competitor.id}
                      className={`hover:bg-slate-800/40 transition-colors ${
                        isTop1
                          ? 'bg-amber-500/5'
                          : isCatLeader
                          ? 'bg-emerald-500/5'
                          : ''
                      }`}
                    >
                      {/* Posición con distintivo de podio */}
                      <td className="py-3 px-3.5 text-center font-mono tabular-nums">
                        {isTop1 ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black text-xs shadow-sm shadow-amber-400/40">
                            1
                          </span>
                        ) : isTop2 ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-300 text-slate-950 font-black text-xs shadow-sm">
                            2
                          </span>
                        ) : isTop3 ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-700 text-white font-black text-xs shadow-sm">
                            3
                          </span>
                        ) : (
                          <span className="text-slate-400 font-bold">{s.rank}</span>
                        )}
                      </td>

                      {/* Dorsal */}
                      <td className="py-3 px-3 text-center">
                        <span className="font-mono tabular-nums font-extrabold text-sm text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2 py-0.5 rounded-lg">
                          #{s.competitor.bib}
                        </span>
                      </td>

                      {/* Atleta y Club */}
                      <td className="py-3 px-3.5">
                        <div className="font-bold text-white leading-snug flex items-center gap-1.5 flex-wrap">
                          <span>{s.competitor.name}</span>
                          {raceState.records.some((r) => r.bib === s.competitor.bib && r.hasSequenceCut) && (
                            <span
                              className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 font-extrabold text-[9px] uppercase tracking-wide inline-flex items-center gap-1"
                              title="Atleta con alerta de recorte o salto de checkpoint previo"
                            >
                              <AlertTriangle className="w-2.5 h-2.5 text-rose-400" />
                              <span>Recorte</span>
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <span>{s.competitor.club || 'Independiente'}</span>
                          <span>·</span>
                          <span className="font-medium text-slate-400">
                            {s.competitor.gender === 'M' ? 'Varonil' : 'Femenil'}
                          </span>
                        </div>
                      </td>

                      {/* Categoría */}
                      <td className="py-3 px-3">
                        <span className="text-slate-300 font-medium">{s.competitor.category}</span>
                      </td>

                      {/* Progreso (Vueltas y CPs) */}
                      <td className="py-3 px-3 text-center">
                        <div className="font-mono tabular-nums font-bold text-xs text-white">
                          {s.isComplete ? (
                            <span className="text-emerald-400 font-extrabold">
                              {s.completedLaps}/{s.targetLaps} completadas
                            </span>
                          ) : s.totalPasses > 0 ? (
                            <span>
                              En Vuelta {s.completedLaps + 1} <span className="text-slate-400 font-normal">({s.completedLaps}/{s.targetLaps})</span>
                            </span>
                          ) : (
                            <span className="text-slate-500">0 / {s.targetLaps}</span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {s.totalPasses} {s.totalPasses === 1 ? 'paso' : 'pasos'}
                        </div>
                      </td>

                      {/* Último Checkpoint */}
                      <td className="py-3 px-3">
                        {s.lastCp ? (
                          <div className="flex items-center gap-2">
                            <CheckpointBadge checkpoint={s.lastCp} size="sm" />
                            <div className="min-w-0">
                              <div className="font-semibold text-white text-xs truncate max-w-[160px]">
                                {s.lastCp.name}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                Km {s.lastCp.km.toFixed(1)}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-500 italic">Sin cruces</span>
                        )}
                      </td>

                      {/* Hora de Cruce (TOD) */}
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-300">
                        {s.timeOfDayFormatted}
                      </td>

                      {/* Tiempo Total de Carrera (Elapsed) */}
                      <td className="py-3 px-3 font-mono tabular-nums font-extrabold text-emerald-400 text-sm">
                        {s.elapsedTimeFormatted}
                      </td>

                      {/* Diferencia vs Líder de Categoría */}
                      <td className="py-3 px-3 font-mono tabular-nums">
                        {s.gapToCategoryLeaderFormatted === 'LÍDER' ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-extrabold tracking-wider">
                            LÍDER CAT.
                          </span>
                        ) : s.gapToCategoryLeaderFormatted === '--' ? (
                          <span className="text-slate-500">--</span>
                        ) : (
                          <span className="text-amber-300 font-semibold">
                            {s.gapToCategoryLeaderFormatted}
                          </span>
                        )}
                      </td>

                      {/* Diferencia vs Líder General */}
                      <td className="py-3 px-3 font-mono tabular-nums">
                        {s.gapToOverallLeaderFormatted === 'LÍDER' ? (
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-extrabold tracking-wider">
                            1º GENERAL
                          </span>
                        ) : s.gapToOverallLeaderFormatted === '--' ? (
                          <span className="text-slate-500">--</span>
                        ) : (
                          <span className="text-slate-300 font-medium">
                            {s.gapToOverallLeaderFormatted}
                          </span>
                        )}
                      </td>

                      {/* Estado */}
                      <td className="py-3 px-3 text-center">
                        {s.isComplete ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-[10px] border border-emerald-500/30">
                            Finalizado
                          </span>
                        ) : s.totalPasses > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-bold text-[10px] border border-blue-500/30">
                            En Ruta
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px]">
                            Esperando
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
    </div>
  );
};
