/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Timer,
  Play,
  RotateCcw,
  Clock,
  Check,
  X,
  AlertTriangle,
  History,
  Zap,
} from 'lucide-react';
import { RaceState } from '../types/triathlon.ts';
import { formatDuration } from '../utils/arbitration.ts';
import { formatTOD } from '../utils/standings.ts';

interface StartTimeModalProps {
  isOpen: boolean;
  onClose: () => void;
  raceState: RaceState;
  setStartTime: (time: number | null) => void;
}

export const StartTimeModal: React.FC<StartTimeModalProps> = ({
  isOpen,
  onClose,
  raceState,
  setStartTime,
}) => {
  const [tab, setTab] = useState<'quick' | 'manual'>('quick');
  const [elapsed, setElapsed] = useState<string>('00:00:00');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);

  // Manual time input: defaults to current local time or existing startTime
  const [manualTime, setManualTime] = useState<string>(() => {
    const d = raceState.startTime ? new Date(raceState.startTime) : new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  });

  const [manualDate, setManualDate] = useState<string>(() => {
    return raceState.raceDate || new Date().toISOString().split('T')[0];
  });

  useEffect(() => {
    if (!isOpen) return;
    if (raceState.startTime) {
      const d = new Date(raceState.startTime);
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      const ss = String(d.getSeconds()).padStart(2, '0');
      setManualTime(`${hh}:${mm}:${ss}`);
    }
  }, [isOpen, raceState.startTime]);

  useEffect(() => {
    if (!raceState.startTime) {
      setElapsed('Sin iniciar');
      return;
    }
    const updateClock = () => {
      const ms = Math.max(0, Date.now() - (raceState.startTime || 0));
      const totalSec = Math.floor(ms / 1000);
      const hh = String(Math.floor(totalSec / 3600)).padStart(2, '0');
      const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
      const ss = String(totalSec % 60).padStart(2, '0');
      setElapsed(`${hh}:${mm}:${ss}`);
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, [raceState.startTime]);

  if (!isOpen) return null;

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3000);
  };

  const handleStartNow = () => {
    const now = Date.now();
    setStartTime(now);
    showFeedback('¡Disparo de salida registrado! Cronómetro en marcha.');
  };

  const handleApplyManual = () => {
    try {
      // Parse manualTime HH:mm:ss
      const parts = manualTime.split(':').map((p) => parseInt(p, 10));
      if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) {
        showFeedback('Formato de hora inválido. Usa HH:MM:SS');
        return;
      }
      const hh = parts[0];
      const mm = parts[1];
      const ss = parts[2] || 0;

      // Construct target Date based on manualDate
      const dateParts = manualDate.split('-').map((p) => parseInt(p, 10));
      const targetDate = new Date();
      if (dateParts.length === 3) {
        targetDate.setFullYear(dateParts[0], dateParts[1] - 1, dateParts[2]);
      }
      targetDate.setHours(hh, mm, ss, 0);

      const targetEpoch = targetDate.getTime();
      setStartTime(targetEpoch);
      showFeedback(`Hora de salida fijada a las ${manualTime}`);
    } catch (err) {
      showFeedback('Error al guardar la hora manual');
    }
  };

  const handleAdjustOffsetMinutes = (deltaMinutes: number) => {
    const current = raceState.startTime || Date.now();
    const updated = current + deltaMinutes * 60 * 1000;
    setStartTime(updated);
    showFeedback(`Reloj ajustado ${deltaMinutes > 0 ? `+${deltaMinutes}` : deltaMinutes} min`);
  };

  const handleResetClock = () => {
    setStartTime(null);
    setConfirmReset(false);
    showFeedback('Cronómetro de salida reiniciado.');
  };

  const isStarted = Boolean(raceState.startTime);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-lg w-full p-5 sm:p-7 shadow-2xl relative flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Timer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                Marcador Oficial de Hora de Inicio
              </h2>
              <span className="text-xs text-slate-400">
                Disparo de salida y sincronización de tiempos para checkpoints
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Clock Display Card */}
        <div className="my-4 p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block mb-0.5">
              Estado de la Carrera
            </span>
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  isStarted ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span className="text-sm font-bold text-white">
                {isStarted ? 'Carrera Oficial en Marcha' : 'Pendiente de Salida'}
              </span>
            </div>
            {raceState.startTime && (
              <span className="text-xs text-slate-400 block mt-1 font-mono tabular-nums">
                Disparo a las {formatTOD(raceState.startTime)}
              </span>
            )}
          </div>

          <div className="text-right">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block mb-0.5">
              Tiempo Transcurrido
            </span>
            <span className="text-2xl sm:text-3xl font-extrabold text-emerald-400 font-mono tabular-nums">
              {elapsed}
            </span>
          </div>
        </div>

        {/* Feedback message banner */}
        {feedbackMsg && (
          <div className="mb-3 px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-100">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{feedbackMsg}</span>
          </div>
        )}

        {/* Mode Selector Tabs */}
        <div className="flex items-center gap-2 mb-4">
          <button
            onClick={() => setTab('quick')}
            className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 ${
              tab === 'quick'
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Disparo en Vivo</span>
          </button>
          <button
            onClick={() => setTab('manual')}
            className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 ${
              tab === 'manual'
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Fijar Hora Manual</span>
          </button>
        </div>

        {/* Tab 1: Quick Start / Calibration */}
        {tab === 'quick' && (
          <div className="space-y-4">
            {!isStarted ? (
              <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 text-center space-y-3">
                <p className="text-xs text-emerald-200">
                  Presiona el botón para dar la salida oficial en este instante exacto. Todos los jueces conectados comenzarán a registrar el tiempo transcurrido en automático.
                </p>
                <button
                  onClick={handleStartNow}
                  className="w-full py-3.5 px-4 bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-extrabold text-sm rounded-xl transition-all shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2"
                >
                  <Play className="w-5 h-5 fill-slate-950" />
                  <span>DAR SALIDA OFICIAL AHORA</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                  <span className="text-xs font-semibold text-slate-300 block mb-2">
                    Micro-ajuste del reloj oficial:
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    <button
                      onClick={() => handleAdjustOffsetMinutes(-5)}
                      className="py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                    >
                      -5 min
                    </button>
                    <button
                      onClick={() => handleAdjustOffsetMinutes(-1)}
                      className="py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                    >
                      -1 min
                    </button>
                    <button
                      onClick={() => handleAdjustOffsetMinutes(1)}
                      className="py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                    >
                      +1 min
                    </button>
                    <button
                      onClick={() => handleAdjustOffsetMinutes(5)}
                      className="py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                    >
                      +5 min
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={handleStartNow}
                    className="text-xs text-slate-400 hover:text-white flex items-center gap-1.5 transition-colors"
                    title="Actualizar el disparo a este segundo"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reiniciar disparo al momento actual</span>
                  </button>

                  <button
                    onClick={() => setConfirmReset(true)}
                    className="text-xs text-rose-400 hover:text-rose-300 transition-colors"
                  >
                    Detener cronómetro
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Manual Time Setting */}
        {tab === 'manual' && (
          <div className="space-y-4 p-4 rounded-2xl bg-slate-950 border border-slate-800">
            <p className="text-xs text-slate-300 leading-relaxed">
              Ingresa la hora exacta del disparo oficial (por ejemplo, si la carrera comenzó a las 07:30:00 o si la campana sonó hace minutos).
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Hora de Salida (HH:MM:SS):
                </label>
                <input
                  type="text"
                  value={manualTime}
                  onChange={(e) => setManualTime(e.target.value)}
                  placeholder="07:30:00"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono tabular-nums text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Fecha de la Prueba:
                </label>
                <input
                  type="date"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  const d = new Date();
                  const hh = String(d.getHours()).padStart(2, '0');
                  const mm = String(d.getMinutes()).padStart(2, '0');
                  const ss = String(d.getSeconds()).padStart(2, '0');
                  setManualTime(`${hh}:${mm}:${ss}`);
                }}
                className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Usar hora del dispositivo actual</span>
              </button>

              <button
                onClick={handleApplyManual}
                className="px-4 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl transition-colors shadow-md shadow-emerald-500/20"
              >
                Guardar Hora Oficial
              </button>
            </div>
          </div>
        )}

        {/* Modal: Confirm Reset */}
        {confirmReset && (
          <div className="fixed inset-0 z-60 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-sm w-full p-5 shadow-2xl">
              <div className="flex items-center gap-2 text-amber-400 mb-2">
                <AlertTriangle className="w-5 h-5" />
                <h4 className="text-sm font-bold text-white">¿Detener Cronómetro?</h4>
              </div>
              <p className="text-xs text-slate-300 mb-4">
                Esto pondrá la carrera en estado "Pendiente de Salida". Los pases existentes no se borrarán, pero el tiempo transcurrido quedará en pausa hasta un nuevo disparo.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleResetClock}
                  className="px-3.5 py-1.5 text-xs font-bold bg-rose-500 hover:bg-rose-400 text-white rounded-lg transition-colors"
                >
                  Sí, Detener
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Close footer button */}
        <div className="pt-4 border-t border-slate-800 flex justify-end shrink-0 mt-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors"
          >
            Cerrar Ventana
          </button>
        </div>
      </div>
    </div>
  );
};
