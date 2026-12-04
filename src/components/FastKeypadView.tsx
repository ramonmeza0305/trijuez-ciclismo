/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState, useRef } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Trash2,
  Flag,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { Checkpoint, Competitor, PassRecord, RaceState } from '../types/triathlon.ts';
import { soundEffects } from '../utils/audioFeedback.ts';
import {
  calculateNextLapNumber,
  getCheckpointCode,
  getCheckpointColor,
  getStartCheckpoint,
  validateCheckpointSequence,
} from '../utils/arbitration.ts';
import { formatElapsedTime } from '../utils/standings.ts';
import { CheckpointBadge } from './CheckpointBadge.tsx';

interface FastKeypadViewProps {
  raceState: RaceState;
  activeCheckpointId: string;
  setActiveCheckpointId: (id: string) => void;
  recordPass: (bib: number, checkpointIdOverride?: string, options?: { hasSequenceCut?: boolean; cutWarning?: string }) => void;
  deleteRecord: (recordId: string) => void;
  lastPassSummary: {
    record: PassRecord;
    competitorName: string;
    lapNumber: number;
    isFinalLap: boolean;
    timestamp: number;
  } | null;
}

export const FastKeypadView: React.FC<FastKeypadViewProps> = ({
  raceState,
  activeCheckpointId,
  setActiveCheckpointId,
  recordPass,
  deleteRecord,
  lastPassSummary,
}) => {
  const [inputBib, setInputBib] = useState<string>('');
  const [duplicateWarning, setDuplicateWarning] = useState<{
    bib: number;
    lastPassTime: number;
    secondsAgo: number;
  } | null>(null);
  const [unknownBibWarning, setUnknownBibWarning] = useState<number | null>(null);
  const [undoableRecordId, setUndoableRecordId] = useState<string | null>(null);
  const [undoTimer, setUndoTimer] = useState<number>(0);
  const [recordToDelete, setRecordToDelete] = useState<PassRecord | null>(null);

  const activeCheckpoint = raceState.checkpoints.find(
    (cp) => cp.id === activeCheckpointId
  ) || raceState.checkpoints[0];

  const activeCpColor = getCheckpointColor(activeCheckpoint);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Undo countdown
  useEffect(() => {
    if (undoTimer > 0) {
      timerRef.current = setTimeout(() => {
        setUndoTimer((t) => t - 1);
      }, 1000);
    } else {
      setUndoableRecordId(null);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [undoTimer]);

  // Update undo button when a new pass is recorded
  useEffect(() => {
    if (lastPassSummary && lastPassSummary.record.checkpointId === activeCheckpointId) {
      setUndoableRecordId(lastPassSummary.record.id);
      setUndoTimer(10);
    }
  }, [lastPassSummary, activeCheckpointId]);

  // Submits the current bib input
  const handleRegister = useCallback(
    (forcedBib?: number) => {
      const bibNum = forcedBib !== undefined ? forcedBib : parseInt(inputBib, 10);
      if (isNaN(bibNum) || bibNum <= 0) {
        soundEffects.playWarningBeep();
        return;
      }

      // 1. Check for double-tap throttle at this checkpoint (within 20 seconds)
      if (forcedBib === undefined) {
        const recentPassAtThisCp = [...raceState.records]
          .filter((r) => r.bib === bibNum && r.checkpointId === activeCheckpointId)
          .sort((a, b) => b.timestamp - a.timestamp)[0];

        if (recentPassAtThisCp) {
          const secondsAgo = Math.floor((Date.now() - recentPassAtThisCp.timestamp) / 1000);
          if (secondsAgo < 20) {
            soundEffects.playWarningBeep();
            setDuplicateWarning({
              bib: bibNum,
              lastPassTime: recentPassAtThisCp.timestamp,
              secondsAgo,
            });
            return;
          }
        }
      }

      // 2. Check if bib exists in database
      const competitor = raceState.competitors.find((c) => c.bib === bibNum);
      if (!competitor && forcedBib === undefined) {
        soundEffects.playWarningBeep();
        setUnknownBibWarning(bibNum);
        return;
      }

      // 3. Check sequence rules (e.g. Did athlete miss prior checkpoints?)
      const seqCheck = validateCheckpointSequence(bibNum, activeCheckpointId, raceState.records, raceState.checkpoints);
      const hasSequenceCut = !seqCheck.isValid;
      const cutWarning = seqCheck.warning;

      // 4. Clear warnings & execute pass
      setDuplicateWarning(null);
      setUnknownBibWarning(null);

      // Determine if final lap (target laps fulfilled upon returning to Point A)
      const startCp = getStartCheckpoint(raceState.checkpoints);
      const startCpId = startCp ? startCp.id : raceState.checkpoints[0]?.id || 'cp-1';
      const pastPassesAtA = raceState.records.filter((r) => r.bib === bibNum && r.checkpointId === startCpId).length;
      const completedLapsAfterThis = activeCheckpointId === startCpId ? pastPassesAtA : Math.max(0, pastPassesAtA - 1);
      const isFinalLap = competitor ? (activeCheckpointId === startCpId && completedLapsAfterThis >= competitor.targetLaps) : false;

      if (hasSequenceCut) {
        soundEffects.playWarningBeep();
      } else if (isFinalLap) {
        soundEffects.playFinalLapBeep();
      } else {
        soundEffects.playSuccessBeep();
      }

      recordPass(bibNum, activeCheckpointId, { hasSequenceCut, cutWarning });
      setInputBib('');
    },
    [inputBib, raceState.records, raceState.checkpoints, raceState.competitors, activeCheckpointId, recordPass]
  );

  // Keypad button click handlers
  const handleDigit = useCallback((digit: string) => {
    soundEffects.playKeyTap();
    setInputBib((prev) => {
      if (prev.length >= 4) return prev; // Tri bibs rarely exceed 4 digits
      return prev + digit;
    });
  }, []);

  const handleBackspace = useCallback(() => {
    soundEffects.playKeyTap();
    setInputBib((prev) => prev.slice(0, -1));
  }, []);

  const handleClear = useCallback(() => {
    soundEffects.playKeyTap();
    setInputBib('');
    setDuplicateWarning(null);
    setUnknownBibWarning(null);
  }, []);

  // Physical keyboard listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in a standard input or textarea
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleRegister();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape' || e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        handleClear();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleDigit, handleRegister, handleBackspace, handleClear]);

  // Lookup candidate competitor as user types
  const candidateBib = parseInt(inputBib, 10);
  const matchedCompetitor = !isNaN(candidateBib)
    ? raceState.competitors.find((c) => c.bib === candidateBib)
    : undefined;

  // Real-time sequence validation for typed bib
  const sequenceValidation = !isNaN(candidateBib) && candidateBib > 0
    ? validateCheckpointSequence(candidateBib, activeCheckpointId, raceState.records, raceState.checkpoints)
    : { isValid: true };

  // Filter recent passes at this checkpoint
  const recentPassesAtCp = [...raceState.records]
    .filter((r) => r.checkpointId === activeCheckpointId)
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 6);

  // Quick undo handler
  const handleUndo = () => {
    if (undoableRecordId) {
      deleteRecord(undoableRecordId);
      setUndoableRecordId(null);
      setUndoTimer(0);
      soundEffects.playWarningBeep();
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-4 py-2.5 sm:py-6">
      {/* Active Checkpoint Station Banner */}
      <div
        className="bg-slate-900 border border-slate-800 rounded-2xl p-2.5 sm:p-4 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg transition-colors"
        style={{ borderColor: `${activeCpColor}40` }}
      >
        <div className="flex items-center gap-3">
          <CheckpointBadge checkpoint={activeCheckpoint} size="xl" />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                Estación de Captura en Ruta
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 font-mono-numbers">
                Km {activeCheckpoint.km.toFixed(1)}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              {activeCheckpoint.name}
            </h1>
            <p className="text-xs text-slate-400">{activeCheckpoint.description}</p>
          </div>
        </div>

        {/* Quick 1-Tap Checkpoint Switcher */}
        <div className="flex items-center gap-2 flex-wrap">
          {raceState.checkpoints.map((cp, idx) => {
            const cpColor = getCheckpointColor(cp, idx);
            const isActive = cp.id === activeCheckpointId;
            const letter = getCheckpointCode(cp, idx);
            return (
              <button
                key={cp.id}
                type="button"
                onClick={() => {
                  setActiveCheckpointId(cp.id);
                  soundEffects.playKeyTap();
                }}
                className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 cursor-pointer shadow-md ${
                  isActive
                    ? 'ring-2 ring-white scale-105 shadow-lg text-white'
                    : 'opacity-75 hover:opacity-100 hover:scale-105 bg-slate-950/80 text-slate-200'
                }`}
                style={{
                  backgroundColor: isActive ? cpColor : undefined,
                  border: `2px solid ${cpColor}`,
                }}
                title={`Cambiar a Punto ${letter}: ${cp.name} (Km ${cp.km.toFixed(1)})`}
              >
                <CheckpointBadge checkpoint={cp} index={idx} size="sm" />
                <span>Punto {letter}</span>
                {isActive && (
                  <span className="text-[10px] font-extrabold uppercase bg-white/20 px-1.5 py-0.5 rounded ml-0.5">
                    Activo
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Grid: Left = Giant Keypad & Display; Right = Confirmation & Recent Reel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Left Column: Input Screen + Numeric Keypad (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          
          {/* Giant Bib Display Screen */}
          <div className="bg-slate-950 border-2 border-slate-800 rounded-2xl p-4 sm:p-6 text-center shadow-inner relative overflow-hidden">
            <div className="text-xs uppercase tracking-widest text-slate-400 font-semibold mb-1">
              Dorsal de Competidor
            </div>

            <div className="h-20 sm:h-24 flex items-center justify-center">
              {inputBib ? (
                <span className="text-6xl sm:text-7xl font-extrabold text-white font-mono-numbers tracking-tight animate-in fade-in zoom-in-95 duration-100">
                  #{inputBib}
                </span>
              ) : (
                <span className="text-4xl sm:text-5xl font-extrabold text-slate-700 font-mono-numbers">
                  # <span className="animate-pulse">_</span>
                </span>
              )}
            </div>

            {/* Matched Competitor live preview under input */}
            <div className="h-6 flex items-center justify-center">
              {matchedCompetitor ? (
                (() => {
                  const startCp = getStartCheckpoint(raceState.checkpoints);
                  const startCpId = startCp ? startCp.id : raceState.checkpoints[0]?.id || 'cp-1';
                  const passesAtA = raceState.records.filter((r) => r.bib === matchedCompetitor.bib && r.checkpointId === startCpId).length;
                  const nextLapNum = calculateNextLapNumber(matchedCompetitor.bib, activeCheckpointId, raceState.records, raceState.checkpoints);
                  const isAtStartCp = activeCheckpointId === startCpId;

                  let lapStatusText = '';
                  if (isAtStartCp) {
                    if (passesAtA === 0) {
                      lapStatusText = 'Salida (Vuelta 1)';
                    } else if (passesAtA >= matchedCompetitor.targetLaps) {
                      lapStatusText = `🏁 META FINAL (Vuelta ${matchedCompetitor.targetLaps} completada)`;
                    } else {
                      lapStatusText = `Vuelta ${passesAtA + 1} (V${passesAtA} cumplida)`;
                    }
                  } else {
                    lapStatusText = `Vuelta ${nextLapNum} en curso`;
                  }

                  return (
                    <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
                      <span className="font-bold text-white">{matchedCompetitor.name}</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-300">{matchedCompetitor.category}</span>
                      <span className="text-slate-500">·</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-bold font-mono-numbers">
                        {lapStatusText}
                      </span>
                    </div>
                  );
                })()
              ) : inputBib && inputBib.length >= 2 ? (
                <div className="text-xs text-amber-400 font-medium flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Dorsal no encontrado en lista de inscritos</span>
                </div>
              ) : (
                <span className="text-[11px] text-slate-500">
                  Usa el teclado en pantalla o presiona números en tu teclado físico
                </span>
              )}
            </div>

            {/* Direct Red Visual Indicator for Checkpoint Sequence Cut */}
            {!sequenceValidation.isValid && (
              <div className="mt-2.5 py-1.5 px-3 rounded-xl bg-rose-950/90 border-2 border-rose-500 text-rose-200 text-xs font-bold flex items-center justify-center gap-2 animate-in fade-in zoom-in-95 shadow-md shadow-rose-950/50">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 animate-pulse" />
                <span className="leading-snug truncate">
                  🚨 {sequenceValidation.warning}
                </span>
              </div>
            )}
          </div>

          {/* Duplicate Tap Warning Box */}
          {duplicateWarning && (
            <div className="bg-amber-950/40 border border-amber-500/40 rounded-xl p-3 flex items-start justify-between gap-3 text-amber-200 text-xs">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Advertencia de doble registro:</span> El dorsal #{duplicateWarning.bib} ya fue registrado hace {duplicateWarning.secondsAgo} segundos en este checkpoint.
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setDuplicateWarning(null)}
                  className="px-2 py-1 text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => handleRegister(duplicateWarning.bib)}
                  className="px-3 py-1 bg-amber-500 text-slate-950 font-bold rounded hover:bg-amber-400 transition-colors"
                >
                  Confirmar igual
                </button>
              </div>
            </div>
          )}

          {/* Unknown Bib Warning Box */}
          {unknownBibWarning && (
            <div className="bg-blue-950/40 border border-blue-500/40 rounded-xl p-3 flex items-start justify-between gap-3 text-blue-200 text-xs">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Dorsal no oficial:</span> El número #{unknownBibWarning} no aparece en la lista de inscritos. ¿Deseas registrar su paso de todos modos?
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setUnknownBibWarning(null)}
                  className="px-2 py-1 text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => handleRegister(unknownBibWarning)}
                  className="px-3 py-1 bg-blue-500 text-white font-bold rounded hover:bg-blue-400 transition-colors"
                >
                  Registrar
                </button>
              </div>
            </div>
          )}

          {/* Massive Touch Keypad */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 bg-slate-900 border border-slate-800 p-3 sm:p-4 rounded-2xl shadow-xl">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                onClick={() => handleDigit(digit)}
                className="h-16 sm:h-20 bg-slate-800 hover:bg-slate-700/80 active:bg-slate-600 active:scale-[0.98] border border-slate-700/80 rounded-xl flex items-center justify-center text-3xl sm:text-4xl font-extrabold text-white font-mono-numbers shadow-sm transition-all cursor-pointer"
                aria-label={`Número ${digit}`}
              >
                {digit}
              </button>
            ))}

            {/* Clear button */}
            <button
              onClick={handleClear}
              className="h-16 sm:h-20 bg-slate-800/60 hover:bg-slate-700/80 active:scale-[0.98] border border-slate-700/60 rounded-xl flex items-center justify-center text-base sm:text-lg font-bold text-slate-400 hover:text-rose-400 transition-all cursor-pointer"
              title="Limpiar (Escape o C)"
            >
              C
            </button>

            {/* Zero */}
            <button
              onClick={() => handleDigit('0')}
              className="h-16 sm:h-20 bg-slate-800 hover:bg-slate-700/80 active:bg-slate-600 active:scale-[0.98] border border-slate-700/80 rounded-xl flex items-center justify-center text-3xl sm:text-4xl font-extrabold text-white font-mono-numbers shadow-sm transition-all cursor-pointer"
              aria-label="Número 0"
            >
              0
            </button>

            {/* Backspace */}
            <button
              onClick={handleBackspace}
              className="h-16 sm:h-20 bg-slate-800/60 hover:bg-slate-700/80 active:scale-[0.98] border border-slate-700/60 rounded-xl flex items-center justify-center text-base sm:text-lg font-bold text-slate-300 hover:text-white transition-all cursor-pointer"
              title="Borrar último dígito (Backspace)"
            >
              ⌫
            </button>
          </div>

          {/* Giant Register Button */}
          <button
            onClick={() => handleRegister()}
            disabled={!inputBib}
            className={`w-full h-16 sm:h-18 rounded-2xl font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-xl transition-all cursor-pointer ${
              !inputBib
                ? 'bg-slate-800 text-slate-500 border border-slate-700/50 cursor-not-allowed'
                : !sequenceValidation.isValid
                ? 'bg-rose-600 hover:bg-rose-500 text-white border-2 border-rose-400 shadow-rose-950/40 active:scale-[0.99]'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 active:scale-[0.99] shadow-emerald-500/20'
            }`}
          >
            <span>{!sequenceValidation.isValid ? 'REGISTRAR CON ALERTA DE RECORTE' : 'REGISTRAR PASO'}</span>
            <span className="text-xs font-mono-numbers opacity-80">(ENTER)</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        {/* Right Column: Feedback Card & Checkpoint Feed (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          
          {/* Quick Undo Card if a pass was just logged */}
          {undoableRecordId && (
            <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 shadow-lg flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-150">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <RotateCcw className="w-4 h-4 text-amber-400 animate-spin" style={{ animationDuration: '4s' }} />
                <span>¿Error al capturar? Deshacer en <strong>{undoTimer}s</strong></span>
              </div>
              <button
                onClick={handleUndo}
                className="px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 hover:bg-rose-500/30 font-semibold text-xs transition-colors flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Deshacer Paso</span>
              </button>
            </div>
          )}

          {/* Last Pass Confirmation Showcase */}
          {lastPassSummary ? (
            <div className={`rounded-2xl p-5 border shadow-xl transition-all ${
              lastPassSummary.isFinalLap
                ? 'bg-emerald-950/60 border-emerald-500 text-emerald-100'
                : 'bg-slate-900 border-slate-800 text-slate-100'
            }`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Último Paso Confirmado
                </span>
                <div className="text-right">
                  <span className="text-xs font-mono-numbers text-slate-300 block">
                    {lastPassSummary.record.timeFormatted}
                  </span>
                  {raceState.startTime && (
                    <span className="text-[10px] font-mono-numbers text-emerald-400 font-bold block">
                      +{formatElapsedTime(lastPassSummary.record.timestamp - raceState.startTime, false)}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-baseline gap-3 mb-2">
                <span className="text-3xl font-extrabold text-white font-mono-numbers">
                  #{lastPassSummary.record.bib}
                </span>
                <span className="text-lg font-bold text-slate-200 truncate">
                  {lastPassSummary.competitorName}
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-300">
                <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 font-bold font-mono-numbers">
                  Vuelta {lastPassSummary.lapNumber}
                </span>
                <span className="flex items-center gap-1.5 text-slate-300">
                  <span>en punto</span>
                  <CheckpointBadge checkpoint={activeCheckpoint} size="xs" />
                </span>
                {lastPassSummary.isFinalLap && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 font-extrabold uppercase text-[10px]">
                    ¡Meta Ciclismo!
                  </span>
                )}
              </div>

              {lastPassSummary.record.hasSequenceCut && (
                <div className="mt-3 py-1.5 px-3 rounded-xl bg-rose-950/90 border border-rose-500/80 text-rose-200 text-xs font-bold flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="truncate">
                    🚨 Alerta de Recorte: {lastPassSummary.record.cutWarning || 'Salto de checkpoint previo'}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-slate-900/50 border border-slate-800/60 rounded-2xl p-6 text-center text-slate-500">
              <Flag className="w-8 h-8 mx-auto mb-2 opacity-40 text-slate-400" />
              <div className="text-sm font-semibold text-slate-300">Esperando primer ciclista</div>
              <div className="text-xs text-slate-500 mt-1">
                Ingresa el número de dorsal cuando el competidor cruce tu punto
              </div>
            </div>
          )}

          {/* Recent Passes Stream at this Checkpoint */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg flex-1">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <span>Pases Recientes en</span>
                <CheckpointBadge checkpoint={activeCheckpoint} size="xs" />
              </span>
              <span className="text-[11px] text-slate-500 font-mono-numbers">
                {recentPassesAtCp.length} capturados
              </span>
            </div>

            {recentPassesAtCp.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No hay registros en este punto de control todavía.
              </div>
            ) : (
              <div className="space-y-2">
                {recentPassesAtCp.map((record) => {
                  const comp = raceState.competitors.find((c) => c.bib === record.bib);
                  return (
                    <div
                      key={record.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 hover:border-slate-700 transition-colors text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-sm font-extrabold text-white font-mono-numbers bg-slate-800 px-2 py-1 rounded-md">
                          #{record.bib}
                        </span>
                        <CheckpointBadge checkpoint={activeCheckpoint} size="xs" />
                        <div>
                          <div className="font-semibold text-slate-200">
                            {comp ? comp.name : `Dorsal #${record.bib}`}
                          </div>
                          <div className="text-[10px] text-slate-400 flex items-center gap-2 mt-0.5">
                            <span>Vuelta {record.lapNumber} · {comp?.category || 'Sin categoría'}</span>
                            {record.hasSequenceCut && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-950/90 border border-rose-500/60 text-rose-300 font-extrabold text-[9px] flex items-center gap-1">
                                <ShieldAlert className="w-3 h-3 text-rose-400" />
                                <span>Recorte</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="text-right font-mono-numbers">
                          <span className="text-[11px] text-slate-300 block">
                            {record.timeFormatted}
                          </span>
                          {raceState.startTime && (
                            <span className="text-[10px] text-emerald-400 font-bold block">
                              +{formatElapsedTime(record.timestamp - raceState.startTime, false)}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setRecordToDelete(record);
                          }}
                          className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                          title="Eliminar este paso (requiere confirmación)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Candado de Seguridad: Modal de confirmación para eliminar pases/vueltas */}
      {recordToDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-5 sm:p-6 shadow-2xl relative">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white">
                  Candado de Seguridad
                </h3>
                <span className="text-[11px] text-slate-400">
                  Confirmación requerida para evitar errores de dedo
                </span>
              </div>
            </div>

            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 mb-4 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Atleta:</span>
                <span className="font-bold text-white">
                  {(() => {
                    const c = raceState.competitors.find((comp) => comp.bib === recordToDelete.bib);
                    return c ? `${c.name} (#${recordToDelete.bib})` : `Dorsal #${recordToDelete.bib}`;
                  })()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Vuelta registrada:</span>
                <span className="font-semibold text-emerald-400">Vuelta {recordToDelete.lapNumber}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Hora de captura:</span>
                <span className="font-mono text-slate-300">{recordToDelete.timeFormatted}</span>
              </div>
            </div>

            <p className="text-xs text-slate-300 mb-5 leading-relaxed">
              ¿Confirmas que deseas anular esta marca de paso? Se actualizará inmediatamente en la matriz oficial y en todos los dispositivos conectados.
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setRecordToDelete(null)}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-colors cursor-pointer text-center"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteRecord(recordToDelete.id);
                  soundEffects.playWarningBeep();
                  setRecordToDelete(null);
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition-colors shadow-md shadow-rose-600/30 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Eliminar Marca</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
