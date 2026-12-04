/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Menu,
  ArrowLeft,
  Volume2,
  VolumeX,
  Users,
  Radio,
  Timer,
  CloudOff,
  User,
  Sliders,
} from 'lucide-react';
import { Checkpoint, RaceState, UserRole } from '../types/triathlon.ts';
import { soundEffects } from '../utils/audioFeedback.ts';
import { formatDuration } from '../utils/arbitration.ts';

interface HeaderProps {
  raceState: RaceState;
  isConnected: boolean;
  connectedJudges: number;
  offlinePendingCount?: number;
  onOpenDrawer: () => void;
  onGoToLobby: () => void;
  onOpenStartTimeModal?: () => void;
  onOpenRaceDetailsModal?: () => void;
  activeTab: 'keypad' | 'matrix' | 'standings' | 'route' | 'map' | 'competitors';
  activeCheckpointId: string;
  setActiveCheckpointId: (id: string) => void;
  judgeName: string;
  setJudgeName: (name: string) => void;
  userRole?: UserRole;
}

export const Header: React.FC<HeaderProps> = ({
  raceState,
  isConnected,
  connectedJudges,
  offlinePendingCount = 0,
  onOpenDrawer,
  onGoToLobby,
  onOpenStartTimeModal,
  onOpenRaceDetailsModal,
  activeTab,
  activeCheckpointId,
  setActiveCheckpointId,
  judgeName,
  setJudgeName,
  userRole = 'keypad_judge',
}) => {
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [elapsedTime, setElapsedTime] = useState<string>('00:00:00');
  const [showJudgeEdit, setShowJudgeEdit] = useState<boolean>(false);
  const [tempJudgeName, setTempJudgeName] = useState<string>(judgeName);

  useEffect(() => {
    soundEffects.enabled = soundOn;
  }, [soundOn]);

  useEffect(() => {
    if (!raceState.startTime) return;
    const interval = setInterval(() => {
      const ms = Date.now() - (raceState.startTime || Date.now());
      setElapsedTime(formatDuration(ms));
    }, 1000);
    return () => clearInterval(interval);
  }, [raceState.startTime]);

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      soundEffects.enabled = next;
      if (next) soundEffects.playSuccessBeep();
      return next;
    });
  };

  const getTabLabel = () => {
    switch (activeTab) {
      case 'keypad':
        return 'Captura en Ruta';
      case 'matrix':
        return 'Hoja de Arbitraje';
      case 'standings':
        return 'Clasificación & Tiempos';
      case 'route':
        return 'Ruta & Checkpoints';
      case 'map':
        return 'Mapa & Recorrido';
      case 'competitors':
        return 'Competidores';
      default:
        return 'Captura';
    }
  };

  const roleTheme = (() => {
    switch (userRole) {
      case 'admin':
        return {
          menuBtn: 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/25',
          badge: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
          badgeText: '🛡️ Admin',
          logoClass: 'bg-amber-500/20 border-amber-500/40 text-amber-400',
        };
      case 'public_spectator':
        return {
          menuBtn: 'bg-blue-500 hover:bg-blue-400 text-slate-950 shadow-blue-500/25',
          badge: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
          badgeText: '🌐 Público',
          logoClass: 'bg-blue-500/20 border-blue-500/40 text-blue-400',
        };
      case 'keypad_judge':
      default:
        return {
          menuBtn: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/25',
          badge: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
          badgeText: '🟢 Juez',
          logoClass: 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400',
        };
    }
  })();

  return (
    <header className="sticky top-0 z-30 bg-slate-900 border-b border-slate-800 text-slate-100 shadow-md">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-4">
        
        {/* Zone 1: Brand / Logo */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink">
          <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg border flex items-center justify-center font-bold text-xs sm:text-sm tracking-wider shrink-0 transition-colors ${roleTheme.logoClass}`}>
            TJ
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs sm:text-base font-bold tracking-tight text-white truncate">
                TriJuez
              </span>
              <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase border ${roleTheme.badge}`}>
                {roleTheme.badgeText}
              </span>
            </div>
            <span className="text-[10px] text-slate-400 -mt-0.5 truncate hidden sm:block max-w-[110px] md:max-w-[150px]">
              {raceState.raceName}
            </span>
          </div>
        </div>

        {/* Zone 2: Prominent Central Hamburger Menu Button */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onOpenDrawer}
            className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl font-extrabold text-xs sm:text-sm transition-all shadow-md cursor-pointer active:scale-[0.98] ${roleTheme.menuBtn}`}
            title="Abrir menú de herramientas y arbitraje"
          >
            <Menu className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
            <span>Menú</span>
            <span className="hidden lg:inline opacity-60 font-normal">|</span>
            <span className="hidden lg:inline text-xs font-semibold max-w-[130px] truncate">
              {getTabLabel()}
            </span>
          </button>

          {/* Direct Race Edit Button for Head Judge / Admin */}
          {userRole === 'admin' && onOpenRaceDetailsModal && (
            <button
              onClick={onOpenRaceDetailsModal}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 transition-all shadow-sm active:scale-95 cursor-pointer"
              title="Redactar y editar datos de la carrera (nombre, lugar, clima, hora y tarjeta) sincronizados en la nube"
            >
              <Sliders className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Editar Carrera</span>
            </button>
          )}

          {/* Return to Lobby button - desktop / tablet only */}
          <button
            onClick={onGoToLobby}
            className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition-colors"
            title="Volver a la portada de presentación y selección de carreras"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-400" />
            <span>Lobby</span>
          </button>
        </div>

        {/* Zone 3: Telemetry, Clock & Audio */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Offline pending badge (judges only) */}
          {userRole !== 'public_spectator' && offlinePendingCount > 0 && (
            <div
              className="flex items-center gap-1 px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-md bg-amber-950/70 border border-amber-500/40 text-amber-300 text-[10px] sm:text-xs font-semibold animate-pulse"
              title={`${offlinePendingCount} pases guardados en el móvil pendientes de sincronizar`}
            >
              <CloudOff className="w-3 h-3 text-amber-400" />
              <span className="font-mono-numbers">{offlinePendingCount}</span>
            </div>
          )}

          {/* Race clock button - prominent top bar display with start trigger */}
          <button
            onClick={userRole !== 'public_spectator' ? onOpenStartTimeModal : undefined}
            className={`flex items-center gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl border text-xs font-mono transition-all ${
              raceState.startTime
                ? 'bg-slate-950/90 border-slate-700 text-slate-100 shadow-sm'
                : 'bg-amber-950/80 border-amber-500/60 text-amber-300 font-bold shadow-md shadow-amber-500/20 animate-pulse'
            } ${userRole !== 'public_spectator' ? 'hover:scale-[1.02] hover:border-amber-400 cursor-pointer active:scale-95' : 'cursor-default'}`}
            title={userRole !== 'public_spectator' ? 'Control de Cronómetro Oficial / Disparo de Salida' : 'Tiempo transcurrido oficial'}
          >
            <Timer className={`w-3.5 h-3.5 shrink-0 ${raceState.startTime ? 'text-amber-400 animate-pulse' : 'text-amber-300'}`} />
            <div className="flex items-center gap-1.5">
              <span className="tabular-nums font-extrabold tracking-wider text-xs sm:text-sm">
                {raceState.startTime ? elapsedTime : '00:00:00'}
              </span>
              {!raceState.startTime && (
                <span className="text-[10px] hidden sm:inline px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 uppercase font-sans font-black">
                  Disparo
                </span>
              )}
            </div>
          </button>

          {/* Real-time judges connected sync indicator (desktop only) */}
          {userRole !== 'public_spectator' && (
            <div
              className={`hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs border ${
                isConnected
                  ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-950/40 border-rose-500/30 text-rose-300'
              }`}
              title={isConnected ? 'Sincronizado en tiempo real' : 'Reconectando con el servidor'}
            >
              <Radio className={`w-3.5 h-3.5 ${isConnected ? 'text-emerald-400' : 'text-rose-400 animate-pulse'}`} />
              <span className="font-mono-numbers font-medium">
                {connectedJudges} {connectedJudges === 1 ? 'juez' : 'jueces'}
              </span>
            </div>
          )}

          {/* Audio toggle button - compact and clean */}
          <button
            onClick={toggleSound}
            className={`p-1.5 sm:p-2 rounded-lg border transition-colors ${
              soundOn
                ? 'bg-slate-800 border-slate-700 text-emerald-400 hover:bg-slate-700'
                : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:bg-slate-800'
            }`}
            title={soundOn ? 'Audio activado' : 'Audio silenciado'}
            aria-label="Alternar sonido"
          >
            {soundOn ? (
              <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
          </button>

          {/* Judge name button (desktop / tablet only) */}
          {userRole !== 'public_spectator' && (
            <button
              onClick={() => {
                setTempJudgeName(judgeName);
                setShowJudgeEdit(true);
              }}
              className="hidden md:flex items-center gap-1 px-2 py-1 text-xs text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 truncate max-w-[100px]"
              title="Editar nombre de juez"
            >
              <User className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="truncate">{judgeName}</span>
            </button>
          )}
        </div>
      </div>

      {/* Modal to edit judge name */}
      {showJudgeEdit && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-base font-bold text-white mb-2">Identificación de Juez</h3>
            <p className="text-xs text-slate-400 mb-4">
              Este nombre quedará registrado en el acta oficial de cada paso capturado desde este dispositivo.
            </p>
            <input
              type="text"
              value={tempJudgeName}
              onChange={(e) => setTempJudgeName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm mb-4 focus:outline-none focus:border-emerald-500"
              placeholder="Ej. Juez Retorno Norte"
              autoFocus
            />
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setShowJudgeEdit(false)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  if (tempJudgeName.trim()) {
                    setJudgeName(tempJudgeName.trim());
                  }
                  setShowJudgeEdit(false);
                }}
                className="px-4 py-2 text-xs font-semibold bg-emerald-500 text-slate-950 rounded-lg hover:bg-emerald-400 transition-colors"
              >
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
