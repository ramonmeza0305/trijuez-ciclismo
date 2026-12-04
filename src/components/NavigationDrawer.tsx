/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  X,
  Keyboard,
  FileSpreadsheet,
  Trophy,
  Map,
  Users,
  Compass,
  Eye,
  FolderKanban,
  Timer,
  Download,
  Radio,
  User,
  ArrowLeft,
  ChevronRight,
  Shield,
  Layers,
  Sliders,
} from 'lucide-react';
import { RaceState, UserRole } from '../types/triathlon.ts';
import { CheckpointBadge } from './CheckpointBadge.tsx';
import { getCheckpointCode, getCheckpointColor } from '../utils/arbitration.ts';

interface NavigationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: 'keypad' | 'matrix' | 'standings' | 'route' | 'map' | 'competitors';
  setActiveTab: (tab: 'keypad' | 'matrix' | 'standings' | 'route' | 'map' | 'competitors') => void;
  raceState: RaceState;
  activeCheckpointId: string;
  setActiveCheckpointId: (id: string) => void;
  judgeName: string;
  onEditJudgeName: () => void;
  onOpenStartTimeModal: () => void;
  onOpenRaceManager: () => void;
  onOpenRaceDetailsModal?: () => void;
  onGoToLobby: () => void;
  onTogglePublicView: () => void;
  isConnected: boolean;
  connectedJudges: number;
  userRole?: UserRole;
}

export const NavigationDrawer: React.FC<NavigationDrawerProps> = ({
  isOpen,
  onClose,
  activeTab,
  setActiveTab,
  raceState,
  activeCheckpointId,
  setActiveCheckpointId,
  judgeName,
  onEditJudgeName,
  onOpenStartTimeModal,
  onOpenRaceManager,
  onOpenRaceDetailsModal,
  onGoToLobby,
  onTogglePublicView,
  isConnected,
  connectedJudges,
  userRole = 'keypad_judge',
}) => {
  if (!isOpen) return null;

  const activeCheckpoint =
    raceState.checkpoints.find((cp) => cp.id === activeCheckpointId) ||
    raceState.checkpoints[0];

  const handleSelectTab = (tab: 'keypad' | 'matrix' | 'standings' | 'route' | 'map' | 'competitors') => {
    setActiveTab(tab);
    onClose();
  };

  const handleDownloadBackup = () => {
    const jsonStr = JSON.stringify(raceState, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = raceState.raceName.replace(/[^a-zA-Z0-9]/g, '_');
    link.href = url;
    link.download = `Respaldo_${safeName}_${raceState.raceDate}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onClose();
  };

  const roleColors = (() => {
    switch (userRole) {
      case 'admin':
        return {
          logo: 'bg-amber-500/15 border-amber-500/30 text-amber-400',
          border: 'border-r border-amber-500/20',
        };
      case 'public_spectator':
        return {
          logo: 'bg-blue-500/15 border-blue-500/30 text-blue-400',
          border: 'border-r border-blue-500/20',
        };
      case 'keypad_judge':
      default:
        return {
          logo: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400',
          border: 'border-r border-emerald-500/20',
        };
    }
  })();

  return (
    <div className="fixed inset-0 z-50 overflow-hidden animate-in fade-in duration-150">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-sm transition-opacity"
      />

      {/* Drawer Container */}
      <div className={`fixed inset-y-0 left-0 max-w-xs sm:max-w-sm w-full bg-slate-900 shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200 ${roleColors.border}`}>
        {/* Drawer Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between shrink-0 bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl border flex items-center justify-center font-extrabold text-sm transition-colors ${roleColors.logo}`}>
              TJ
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate leading-tight">
                TriJuez Ciclismo
              </h3>
              <span className="text-[11px] text-slate-400 truncate block">
                {raceState.raceName}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            title="Cerrar menú"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Navigation Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5 custom-scrollbar">
          {/* Active Profile Pill & Switch Action */}
          <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Perfil Activo
              </span>
              {userRole === 'keypad_judge' && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  🟢 Capturador
                </span>
              )}
              {userRole === 'admin' && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  🛡️ Administrador
                </span>
              )}
              {userRole === 'public_spectator' && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-blue-500/20 text-blue-400 border border-blue-500/30">
                  🌐 Mapa Público
                </span>
              )}
            </div>

            <button
              onClick={() => {
                onClose();
                onGoToLobby();
              }}
              className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/60 text-left transition-colors flex items-center justify-between group"
            >
              <div className="flex items-center gap-2 text-xs text-slate-200">
                <ArrowLeft className="w-3.5 h-3.5 text-emerald-400 group-hover:-translate-x-0.5 transition-transform" />
                <span className="font-semibold text-white">Cambiar de Perfil o Carrera</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-300" />
            </button>
          </div>

          {/* ========================================================
              ROLE: CAPTURADOR DE CHECKPOINT (JUEZ EN RUTA)
             ======================================================== */}
          {userRole === 'keypad_judge' && (
            <>
              {/* Section: Jueces en Ruta (Captura) */}
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block px-2 mb-1.5">
                  Herramientas de Campo
                </span>
                <div className="space-y-1">
                  <button
                    onClick={() => handleSelectTab('keypad')}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      activeTab === 'keypad'
                        ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Keyboard className="w-4 h-4" />
                      <span>Teclado de Captura Rápida</span>
                    </div>
                    <CheckpointBadge checkpoint={activeCheckpoint} size="xs" />
                  </button>

                  {/* 1-Tap Checkpoint switch buttons */}
                  <div className="pl-3 pr-2 py-2 space-y-1.5 bg-slate-950/70 rounded-xl border border-slate-800/60 mt-1">
                    <span className="text-[10px] text-slate-400 font-bold block">
                      Selecciona tu estación de captura:
                    </span>
                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                      {raceState.checkpoints.map((cp, idx) => {
                        const cpColor = getCheckpointColor(cp, idx);
                        const isActive = cp.id === activeCheckpointId;
                        const letter = getCheckpointCode(cp, idx);
                        return (
                          <button
                            key={cp.id}
                            type="button"
                            onClick={() => setActiveCheckpointId(cp.id)}
                            className={`px-2 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                              isActive
                                ? 'ring-2 ring-white text-white shadow-md'
                                : 'opacity-70 hover:opacity-100 bg-slate-900 text-slate-300'
                            }`}
                            style={{
                              backgroundColor: isActive ? cpColor : undefined,
                              border: `1.5px solid ${cpColor}`,
                            }}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: cpColor }}
                            />
                            <span className="truncate">Punto {letter}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Consulta de Ruta & Atletas */}
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block px-2 mb-1.5">
                  Consulta de Circuito
                </span>
                <div className="space-y-1">
                  <button
                    onClick={() => handleSelectTab('map')}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      activeTab === 'map'
                        ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Compass className="w-4 h-4 text-emerald-400" />
                      <span>Mapa & Recorrido del Circuito</span>
                    </div>
                  </button>

                  <button
                    onClick={() => handleSelectTab('competitors')}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      activeTab === 'competitors'
                        ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Users className="w-4 h-4 text-slate-400" />
                      <span>Lista de Atletas Inscritos</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {raceState.competitors.length}
                    </span>
                  </button>
                </div>
              </div>

              {/* Cronómetro Oficial del Juez */}
              <div className="p-3 rounded-2xl bg-amber-950/40 border border-amber-500/40">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <Timer className="w-3.5 h-3.5" />
                    <span>Cronómetro Oficial de Carrera</span>
                  </span>
                  <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                    raceState.startTime
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse'
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}>
                    {raceState.startTime ? 'En Marcha' : 'Disparo Pendiente'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStartTimeModal();
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-300 font-bold text-xs flex items-center justify-between transition-all hover:scale-[1.01] cursor-pointer"
                  title="Abrir modal de disparo de salida o sincronizar cronómetro"
                >
                  <span className="font-mono text-xs sm:text-sm tracking-wide">
                    {raceState.startTime ? '⏱️ Ver / Ajustar Cronómetro' : '⏱️ Disparo de Salida (00:00:00)'}
                  </span>
                  <ChevronRight className="w-4 h-4 text-amber-400" />
                </button>
              </div>
            </>
          )}

          {/* ========================================================
              ROLE: ADMINISTRADOR DE LA CARRERA (FULL ACCESS)
             ======================================================== */}
          {userRole === 'admin' && (
            <>
              {/* Section: Arbitraje & Mesa de Control */}
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block px-2 mb-1.5">
                  Arbitraje & Mesa de Control
                </span>
                <div className="space-y-1">
                  <button
                    onClick={() => handleSelectTab('matrix')}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      activeTab === 'matrix'
                        ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Hoja de Arbitraje Oficial</span>
                    </div>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold ${
                        activeTab === 'matrix' ? 'bg-slate-950/30 text-slate-950' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {raceState.records.length}
                    </span>
                  </button>

                  <button
                    onClick={() => handleSelectTab('standings')}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      activeTab === 'standings'
                        ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Trophy className="w-4 h-4 text-amber-400" />
                      <span>Clasificación & Tiempos</span>
                    </div>
                    <span className="text-[10px] text-amber-400 font-bold uppercase">Podio</span>
                  </button>

                  <button
                    onClick={() => {
                      onClose();
                      onOpenStartTimeModal();
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <Timer className="w-4 h-4 text-amber-400" />
                      <span>Control de Salida / Disparo</span>
                    </div>
                    <span className="text-[10px] text-slate-500">
                      {raceState.startTime ? 'En Marcha' : 'Pendiente'}
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      onClose();
                      if (onOpenRaceDetailsModal) onOpenRaceDetailsModal();
                    }}
                    className="w-full text-left p-2.5 rounded-xl text-xs font-bold text-amber-300 bg-amber-950/50 border border-amber-500/50 hover:bg-amber-900/50 transition-all flex items-center justify-between shadow-sm group cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                        <Sliders className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-white font-extrabold truncate">Edición Completa de la Carrera</div>
                        <div className="text-[10px] text-amber-400/80 font-normal truncate">Redactar datos, clima y tarjeta en la nube</div>
                      </div>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded font-black uppercase bg-amber-500 text-slate-950 shrink-0">
                      Juez
                    </span>
                  </button>
                </div>
              </div>

              {/* Section: Circuito & Atletas */}
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block px-2 mb-1.5">
                  Circuito & Competidores
                </span>
                <div className="space-y-1">
                  <button
                    onClick={() => handleSelectTab('route')}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      activeTab === 'route'
                        ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Map className="w-4 h-4" />
                      <span>Puntos de Control (Checkpoints)</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {raceState.checkpoints.length} CPs
                    </span>
                  </button>

                  <button
                    onClick={() => handleSelectTab('competitors')}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      activeTab === 'competitors'
                        ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Users className="w-4 h-4" />
                      <span>Atletas Inscritos</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {raceState.competitors.length}
                    </span>
                  </button>

                  <button
                    onClick={() => handleSelectTab('map')}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      activeTab === 'map'
                        ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Compass className="w-4 h-4 text-emerald-400" />
                      <span>Mapa & Recorrido Virtual</span>
                    </div>
                  </button>

                  <button
                    onClick={() => handleSelectTab('keypad')}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      activeTab === 'keypad'
                        ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Keyboard className="w-4 h-4 text-slate-400" />
                      <span>Probar Teclado de Captura</span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Section: Configuración Avanzada & Respaldos */}
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block px-2 mb-1.5">
                  Respaldos & Eventos
                </span>
                <div className="space-y-1">
                  <button
                    onClick={handleDownloadBackup}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <Download className="w-4 h-4 text-slate-400" />
                      <span>Descargar Respaldo Oficial (.json)</span>
                    </div>
                    <span className="text-[10px] text-slate-500">JSON</span>
                  </button>

                  <button
                    onClick={() => {
                      onClose();
                      onOpenRaceManager();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <FolderKanban className="w-4 h-4 text-slate-400" />
                      <span>Gestor de Todas las Carreras</span>
                    </div>
                    <span className="text-[10px] text-slate-500">Multi-evento</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* ========================================================
              ROLE: MAPA PÚBLICO (ESPECTADOR)
             ======================================================== */}
          {userRole === 'public_spectator' && (
            <>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400 block px-2 mb-1.5">
                  Seguimiento en Vivo
                </span>
                <div className="space-y-1">
                  <button
                    onClick={() => handleSelectTab('map')}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      activeTab === 'map'
                        ? 'bg-blue-500 text-slate-950 shadow-md shadow-blue-500/20'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Compass className="w-4 h-4 text-blue-400" />
                      <span>Mapa & Recorrido Virtual en Vivo</span>
                    </div>
                    <span className="text-[10px] text-blue-400 font-bold">Activo</span>
                  </button>

                  <button
                    onClick={() => handleSelectTab('standings')}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      activeTab === 'standings'
                        ? 'bg-blue-500 text-slate-950 shadow-md shadow-blue-500/20'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Trophy className="w-4 h-4 text-amber-400" />
                      <span>Clasificación & Podio</span>
                    </div>
                  </button>

                  <button
                    onClick={() => handleSelectTab('competitors')}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      activeTab === 'competitors'
                        ? 'bg-blue-500 text-slate-950 shadow-md shadow-blue-500/20'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Users className="w-4 h-4 text-slate-400" />
                      <span>Atletas Participantes</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {raceState.competitors.length}
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Drawer Footer: Judge info & Live Sync */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/80 shrink-0 space-y-2">
          {/* Judge Identity */}
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-slate-300 truncate">
              <User className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate font-semibold">{judgeName}</span>
            </div>
            <button
              onClick={() => {
                onClose();
                onEditJudgeName();
              }}
              className="text-[11px] text-emerald-400 hover:underline shrink-0"
            >
              Cambiar
            </button>
          </div>

          {/* Sync status */}
          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/60">
            <span className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  isConnected ? 'bg-emerald-400' : 'bg-rose-400 animate-pulse'
                }`}
              />
              <span>{isConnected ? 'Sincronizado' : 'Reconectando'}</span>
            </span>
            <span className="font-mono tabular-nums">
              {connectedJudges} {connectedJudges === 1 ? 'juez conectado' : 'jueces conectados'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
