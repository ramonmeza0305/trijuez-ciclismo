/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Trophy,
  Plus,
  Keyboard,
  Shield,
  Compass,
  Calendar,
  MapPin,
  Users,
  Copy,
  Trash2,
  CheckCircle2,
  ChevronRight,
  X,
  Lock,
  Eye,
  Info,
  Radio,
  FileSpreadsheet,
  CloudSun,
  Sliders,
  Timer,
  ArrowLeft,
  ArrowRight,
  Upload,
  Sparkles,
  Camera,
  Layers,
} from 'lucide-react';
import { Competitor, RaceState, SavedRaceSummary, UserRole } from '../types/triathlon.ts';
import { AdminPinModal } from './AdminPinModal.tsx';
import { RaceDetailsEditModal } from './RaceDetailsEditModal.tsx';
import { CompetitorDatabaseLoader } from './CompetitorDatabaseLoader.tsx';

interface RaceLobbyViewProps {
  raceState: RaceState;
  savedRaces: SavedRaceSummary[];
  onSelectRace: (raceId: string, role: UserRole) => void;
  onCreateRace: (name: string, date: string, location: string, cloneCategories?: boolean) => void;
  onDuplicateRace: (sourceRaceId: string, newName: string) => void;
  onDeleteRace: (raceId: string) => void;
  onRestoreBackup?: (state: RaceState) => void;
  onSwitchRace?: (raceId: string) => void;
  onUpdateRaceConfig?: (details: Partial<RaceState>) => void;
  onImportCompetitors?: (competitors: Competitor[]) => void;
  onOpenStartTimeModal?: () => void;
}

export const RaceLobbyView: React.FC<RaceLobbyViewProps> = ({
  raceState,
  savedRaces,
  onSelectRace,
  onCreateRace,
  onDuplicateRace,
  onDeleteRace,
  onSwitchRace,
  onUpdateRaceConfig,
  onImportCompetitors,
  onOpenStartTimeModal,
}) => {
  // Navigation level: 'cover' (Nivel 1: Portada, Edición de Tarjeta y Carga de Competidores)
  // or 'operations' (Nivel 2: Los 3 Menús de Perfiles en Desvanecido)
  const [lobbyLevel, setLobbyLevel] = useState<'cover' | 'operations'>('cover');

  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [showAdminPinModal, setShowAdminPinModal] = useState<boolean>(false);
  const [showDetailsEditModal, setShowDetailsEditModal] = useState<boolean>(false);
  const [showCompetitorLoader, setShowCompetitorLoader] = useState<boolean>(false);
  const [showInfoModal, setShowInfoModal] = useState<boolean>(false);
  const [infoModalContent, setInfoModalContent] = useState<{
    title: string;
    badge?: string;
    description: string;
    bulletPoints?: string[];
  } | null>(null);
  const [pinModalAction, setPinModalAction] = useState<'enter_admin' | 'edit_card'>('enter_admin');
  const [selectedRaceIdForAdmin, setSelectedRaceIdForAdmin] = useState<string>('');

  const [newName, setNewName] = useState<string>('');
  const [newDate, setNewDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [newLocation, setNewLocation] = useState<string>('');
  const [cloneCategories, setCloneCategories] = useState<boolean>(true);

  // In-app modal states
  const [raceToDelete, setRaceToDelete] = useState<SavedRaceSummary | null>(null);
  const [raceToDuplicate, setRaceToDuplicate] = useState<SavedRaceSummary | null>(null);
  const [dupNameInput, setDupNameInput] = useState<string>('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3000);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreateRace(newName.trim(), newDate, newLocation.trim(), cloneCategories);
    setNewName('');
    setShowCreateModal(false);
    showFeedback('¡Nueva carrera creada con éxito!');
  };

  // Ensure current active race is represented if savedRaces is empty
  const raceList: SavedRaceSummary[] =
    savedRaces.length > 0
      ? savedRaces
      : [
          {
            id: raceState.id || 'race-default',
            name: raceState.raceName,
            date: raceState.raceDate,
            location: raceState.raceLocation,
            athletesCount: raceState.competitors.length,
            passesCount: raceState.records.length,
            hasMap: Boolean(raceState.routeMap?.imageUrl),
            lastModified: raceState.startTime || Date.now(),
            description: raceState.description,
            weather: raceState.weather,
            organizer: raceState.organizer,
            cardThemeColor: raceState.cardThemeColor,
          },
        ];

  // Active selected race in Lobby
  const [activeSelectedRaceId, setActiveSelectedRaceId] = useState<string>(() => {
    return localStorage.getItem('trijuez_active_race_id') || raceState.id || raceList[0]?.id || 'race-default';
  });

  // Keep activeSelectedRaceId synchronized whenever raceState.id updates from server or cloud
  useEffect(() => {
    if (raceState.id && raceState.id !== activeSelectedRaceId) {
      setActiveSelectedRaceId(raceState.id);
    }
  }, [raceState.id]);

  const isViewingActiveRace = !activeSelectedRaceId || activeSelectedRaceId === (raceState.id || 'race-default');

  const displayedRace: SavedRaceSummary = isViewingActiveRace
    ? {
        id: raceState.id || 'race-default',
        name: raceState.raceName,
        date: raceState.raceDate,
        location: raceState.raceLocation,
        athletesCount: raceState.competitors.length,
        passesCount: raceState.records.length,
        hasMap: Boolean(raceState.routeMap?.imageUrl),
        lastModified: raceState.startTime || Date.now(),
        description: raceState.description,
        weather: raceState.weather,
        organizer: raceState.organizer,
        cardThemeColor: raceState.cardThemeColor,
      }
    : (raceList.find((r) => r.id === activeSelectedRaceId) || raceList[0]);

  const currentSelectedRace = displayedRace;
  const activeThemeColor = displayedRace.cardThemeColor || '#6366f1';
  const activeOrganizer = displayedRace.organizer || 'Comité Organizador';
  const activeWeather = displayedRace.weather || '24°C · Despejado y brisa suave';
  const activeDescription = displayedRace.description || 'Circuito cerrado de ciclismo sobre asfalto. Zona de transición Box T1 activa.';
  const isRaceStarted = isViewingActiveRace ? Boolean(raceState.startTime) : false;
  const currentAthletesCount = displayedRace.athletesCount;
  const currentPassesCount = displayedRace.passesCount;

  const openRaceInfo = () => {
    setInfoModalContent({
      title: currentSelectedRace.name,
      badge: activeOrganizer,
      description: activeDescription,
      bulletPoints: [
        `Sede y Circuito: ${currentSelectedRace.location || 'Circuito de Triatlón'}`,
        `Condiciones Ambientales: ${activeWeather}`,
        `Puntos de Control (${raceState.checkpoints.length}): ${raceState.checkpoints.map((cp) => cp.name).join(' → ') || 'Punto A, Punto B...'}`,
        'Motor de Vueltas Oficial: Valida secuencia de paso por checkpoints obligatorios, consolida lecturas duplicadas en < 15s y alerta sobre recortes de ruta.',
      ],
    });
  };

  const handleSwitchActiveRace = (raceId: string) => {
    setActiveSelectedRaceId(raceId);
    try {
      localStorage.setItem('trijuez_active_race_id', raceId);
    } catch {}
    if (onSwitchRace) {
      onSwitchRace(raceId);
    }
  };

  const handleEnterAsRole = (role: UserRole) => {
    const raceId = currentSelectedRace.id;
    if (role === 'admin') {
      setSelectedRaceIdForAdmin(raceId);
      setPinModalAction('enter_admin');
      setShowAdminPinModal(true);
    } else {
      onSelectRace(raceId, role);
    }
  };

  const handleOpenCardEditor = () => {
    setSelectedRaceIdForAdmin(currentSelectedRace.id);
    setPinModalAction('edit_card');
    setShowAdminPinModal(true);
  };

  const handlePinSuccess = () => {
    setShowAdminPinModal(false);
    if (pinModalAction === 'edit_card') {
      setShowDetailsEditModal(true);
    } else {
      onSelectRace(selectedRaceIdForAdmin, 'admin');
    }
  };

  const handleSaveRaceDetails = (details: Partial<RaceState>) => {
    if (onUpdateRaceConfig) {
      onUpdateRaceConfig(details);
    }
    showFeedback('¡Datos y personalización de la tarjeta actualizados!');
  };

  const handleImportAthletes = (competitors: Competitor[]) => {
    if (onImportCompetitors) {
      onImportCompetitors(competitors);
    }
    showFeedback(`¡Base de datos actualizada! ${competitors.length} competidores registrados.`);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-indigo-500 selection:text-white">
      {/* Top Banner Navigation */}
      <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 pt-6 sm:pt-8 pb-6">
        
        {/* App Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/40 flex items-center justify-center text-indigo-400 font-black text-xl shadow-lg shadow-indigo-500/10">
              TJ
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  TriJuez <span className="text-indigo-400">Ciclismo</span>
                </h1>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                  v3.0 Oficial
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Plataforma oficial de arbitraje de triatlón, captura en puestos y seguimiento virtual
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Create New Race Button */}
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-5 py-2.5 text-xs font-black rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition-all shadow-lg shadow-indigo-600/30 flex items-center gap-2 cursor-pointer active:scale-[0.98]"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Crear Nueva Carrera</span>
            </button>
          </div>
        </div>

        {/* Feedback Alert */}
        {feedbackMsg && (
          <div className="mt-4 px-4 py-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-100">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
        )}

        {/* ============================================================ */}
        {/* NIVEL 1: PORTADA OFICIAL DE LA CARRERA, EDICIÓN Y ATLETAS   */}
        {/* ============================================================ */}
        {/* ============================================================ */}
        {/* NIVEL 1: PORTADA OFICIAL ULTRA-SIMPLIFICADA                 */}
        {/* ============================================================ */}
        {lobbyLevel === 'cover' && (
          <div className="animate-in fade-in duration-200">
            {/* Race Switcher Dropdown (only if multiple races are stored) */}
            {raceList.length > 1 && (
              <div className="mt-4 mb-3 flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
                <span className="text-xs text-slate-400 font-medium">Carrera cargada:</span>
                <select
                  value={activeSelectedRaceId}
                  onChange={(e) => handleSwitchActiveRace(e.target.value)}
                  className="bg-slate-950 text-white font-bold border border-slate-700 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  {raceList.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.date})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Official Loaded Race Card */}
            <div
              className="mt-4 p-6 sm:p-7 rounded-3xl bg-slate-900/95 border-2 shadow-2xl transition-all relative overflow-hidden mb-6"
              style={{
                borderColor: `${activeThemeColor}80`,
                boxShadow: `0 16px 40px -10px ${activeThemeColor}35`,
              }}
            >
              {/* Ambient Glow */}
              <div
                className="absolute -top-32 -right-32 w-80 h-80 rounded-full blur-3xl pointer-events-none opacity-20"
                style={{ backgroundColor: activeThemeColor }}
              />

              <div className="relative z-10 flex flex-col gap-5">
                {/* Header & Badges Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="px-3 py-1 rounded text-[11px] font-black uppercase text-white shadow-sm tracking-wide"
                      style={{ backgroundColor: activeThemeColor }}
                    >
                      {activeOrganizer}
                    </span>
                    <span className="text-xs text-slate-300 font-mono flex items-center gap-1.5 bg-slate-950/70 px-2.5 py-1 rounded-xl border border-slate-800">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{currentSelectedRace.date}</span>
                    </span>
                    <span className="text-[11px] px-2.5 py-1 rounded-xl bg-slate-950/70 text-slate-300 font-medium flex items-center gap-1.5 border border-slate-800">
                      <CloudSun className="w-3.5 h-3.5 text-amber-400" />
                      <span>{activeWeather}</span>
                    </span>
                  </div>

                  {/* Minimalist Info Popover Trigger */}
                  <button
                    type="button"
                    onClick={openRaceInfo}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700/80 text-xs font-semibold transition-all cursor-pointer shadow-sm self-start sm:self-auto active:scale-95"
                    title="Ver ficha técnica, notas del circuito y reglas de vueltas"
                  >
                    <Info className="w-4 h-4 text-indigo-400" />
                    <span>Ficha e Información</span>
                  </button>
                </div>

                {/* Event Title & Location */}
                <div className="flex items-start gap-4">
                  <div
                    className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center font-bold text-white shrink-0 shadow-lg ring-2 ring-white/20"
                    style={{ backgroundColor: activeThemeColor }}
                  >
                    <Trophy className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-white leading-tight">
                      {currentSelectedRace.name}
                    </h2>
                    <div className="flex items-center gap-1.5 mt-1.5 text-xs text-slate-300">
                      <MapPin className="w-3.5 h-3.5" style={{ color: activeThemeColor }} />
                      <span className="font-semibold text-slate-200">{currentSelectedRace.location || 'Circuito de Triatlón'}</span>
                    </div>
                  </div>
                </div>

                {/* DOMINANT PRIMARY BUTTON: Enter Competition */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setLobbyLevel('operations')}
                    className="w-full py-4 px-6 rounded-2xl font-black text-base sm:text-lg text-slate-950 transition-all flex items-center justify-center gap-3 shadow-xl cursor-pointer active:scale-[0.99] group hover:brightness-110"
                    style={{
                      backgroundColor: '#10b981',
                      boxShadow: '0 12px 30px -8px rgba(16, 185, 129, 0.45)',
                    }}
                  >
                    <span className="tracking-wide">🏁 ENTRAR AL PANEL DE ARBITRAJE</span>
                    <ArrowRight className="w-5 h-5 stroke-[2.5] ml-auto group-hover:translate-x-1.5 transition-transform" />
                  </button>
                </div>

                {/* Compact Metrics & Management Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
                  <div className="flex items-center gap-4 text-xs font-mono">
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <Users className="w-4 h-4 text-indigo-400" />
                      <span className="font-bold text-white">{currentAthletesCount}</span>
                      <span className="text-slate-400">Atletas</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <Layers className="w-4 h-4 text-emerald-400" />
                      <span className="font-bold text-white">{currentPassesCount}</span>
                      <span className="text-slate-400">Pases</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <MapPin className="w-4 h-4 text-amber-400" />
                      <span className="font-bold text-white">{raceState.checkpoints.length}</span>
                      <span className="text-slate-400">Puntos</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenCardEditor}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all cursor-pointer"
                      title="Editar nombre, sede, clima y colores (PIN)"
                    >
                      <Sliders className="w-3.5 h-3.5 text-amber-400" />
                      <span>Editar Tarjeta</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCompetitorLoader(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/40 transition-all cursor-pointer"
                      title="Cargar base de datos de competidores (Excel/PDF)"
                    >
                      <Upload className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Cargar Atletas</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* NIVEL 2: CENTRO DE OPERACIONES & 3 PERFILES EN DESVANECIDO   */}
        {/* ============================================================ */}
        {lobbyLevel === 'operations' && (
          <div className="animate-in fade-in duration-300">
            
            {/* Return Button & Context Header */}
            <div className="mt-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-lg">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setLobbyLevel('cover')}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white flex items-center gap-2 transition-all cursor-pointer border border-slate-700 active:scale-95"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Volver a la Portada de Carrera</span>
                </button>

                <div className="hidden sm:block text-slate-700">|</div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-white truncate max-w-xs sm:max-w-md">
                      {currentSelectedRace.name}
                    </span>
                    <span
                      className="text-[10px] px-2 py-0.5 rounded text-white font-black uppercase"
                      style={{ backgroundColor: activeThemeColor }}
                    >
                      {activeOrganizer}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-[11px] font-mono text-slate-400 bg-slate-950 px-3 py-1 rounded-xl border border-slate-800 self-start sm:self-auto flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>{currentAthletesCount} Atletas · {currentPassesCount} Pases</span>
              </div>
            </div>

            {/* Title and Minimalist Header */}
            <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  Perfiles de Operación
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Selecciona el módulo para comenzar a trabajar en tiempo real
                </p>
              </div>
              <span className="text-[11px] text-slate-500 hidden sm:inline">
                Toca ℹ️ en cada tarjeta para ver su descripción
              </span>
            </div>

            {/* 3 Streamlined Profile Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
              {/* Card 1: Capturador de CheckPoint */}
              <div
                onClick={() => handleEnterAsRole('keypad_judge')}
                className="group relative bg-slate-900/90 hover:bg-slate-900 border-2 border-emerald-500/40 hover:border-emerald-400 rounded-3xl p-6 transition-all duration-200 cursor-pointer shadow-xl hover:shadow-emerald-500/10 hover:-translate-y-1 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition-transform">
                      <Keyboard className="w-7 h-7" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        Jueces en Ruta
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInfoModalContent({
                            title: 'Capturador de CheckPoint',
                            badge: 'Jueces en Ruta',
                            description:
                              'Teclado numérico táctil optimizado para móviles y tablets en exteriores. Registra los pasos de dorsales en los checkpoints asignados.',
                            bulletPoints: [
                              'Soporte offline completo con sincronización al volver a conectarse.',
                              'Deduplicación multi-operador (< 15 segundos) automática.',
                              'Indicador sonoro en cada captura exitosa.',
                            ],
                          });
                        }}
                        className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                        title="Ver detalles"
                      >
                        <Info className="w-4 h-4 text-emerald-400" />
                      </button>
                    </div>
                  </div>

                  <h4 className="text-lg font-black text-white group-hover:text-emerald-300 transition-colors mb-1.5">
                    Capturador de CheckPoint
                  </h4>

                  <p className="text-xs text-slate-400 leading-relaxed mb-6">
                    Teclado táctil rápido y sincronización en vivo.
                  </p>
                </div>

                <div>
                  <div className="w-full py-3 px-4 rounded-xl bg-emerald-500 group-hover:bg-emerald-400 text-slate-950 font-extrabold text-xs transition-all shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2">
                    <Radio className="w-4 h-4 stroke-[2.5]" />
                    <span>Entrar a Capturar Dorsales</span>
                    <ChevronRight className="w-4 h-4 ml-auto" />
                  </div>
                </div>
              </div>

              {/* Card 2: Juez Árbitro / Administrador de la Carrera */}
              <div
                onClick={() => handleEnterAsRole('admin')}
                className="group relative bg-slate-900/90 hover:bg-slate-900 border-2 border-amber-500/40 hover:border-amber-400 rounded-3xl p-6 transition-all duration-200 cursor-pointer shadow-xl hover:shadow-amber-500/10 hover:-translate-y-1 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400 group-hover:scale-110 transition-transform">
                      <Shield className="w-7 h-7" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        <span>Mesa de Control</span>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInfoModalContent({
                            title: 'Mesa de Arbitraje y Hoja Oficial',
                            badge: 'Juez Árbitro (PIN 1234)',
                            description:
                              'Panel central del juez árbitro con control absoluto de la competencia, hoja de arbitraje oficial, penalizaciones y matriz de vueltas.',
                            bulletPoints: [
                              'Control oficial del cronómetro y disparo de salida.',
                              'Auditoría y corrección de pasos erróneos.',
                              'Descarga de actas oficiales para la federación.',
                            ],
                          });
                        }}
                        className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                        title="Ver detalles"
                      >
                        <Info className="w-4 h-4 text-amber-400" />
                      </button>
                    </div>
                  </div>

                  <h4 className="text-lg font-black text-white group-hover:text-amber-300 transition-colors mb-1.5">
                    Juez Árbitro / Mesa Oficial
                  </h4>

                  <p className="text-xs text-slate-400 leading-relaxed mb-6">
                    Arbitraje oficial, penalizaciones y matriz de vueltas.
                  </p>
                </div>

                <div>
                  <div className="w-full py-3 px-4 rounded-xl bg-amber-500 group-hover:bg-amber-400 text-slate-950 font-extrabold text-xs transition-all shadow-md shadow-amber-500/20 flex items-center justify-center gap-2">
                    <Lock className="w-4 h-4 stroke-[2.5]" />
                    <span>Acceso Juez Árbitro (PIN)</span>
                    <ChevronRight className="w-4 h-4 ml-auto" />
                  </div>
                </div>
              </div>

              {/* Card 3: Mapa Público */}
              <div
                onClick={() => handleEnterAsRole('public_spectator')}
                className="group relative bg-slate-900/90 hover:bg-slate-900 border-2 border-blue-500/40 hover:border-blue-400 rounded-3xl p-6 transition-all duration-200 cursor-pointer shadow-xl hover:shadow-blue-500/10 hover:-translate-y-1 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-14 h-14 rounded-2xl bg-blue-500/15 border border-blue-500/40 flex items-center justify-center text-blue-400 group-hover:scale-110 transition-transform">
                      <Compass className="w-7 h-7" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-blue-500/20 text-blue-300 border border-blue-500/30">
                        Público Libre
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInfoModalContent({
                            title: 'Mapa Público en Vivo',
                            badge: 'Público y Espectadores',
                            description:
                              'Pantalla pública para pantallas gigantes, móviles de familias y espectadores. Visualización en directo de la ruta, atletas y clasificaciones.',
                            bulletPoints: [
                              'Pines interactivos con calibración táctil directa.',
                              'Sincronización en tiempo real sin recargar la página.',
                              'Modo de pantalla completa optimizado.',
                            ],
                          });
                        }}
                        className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                        title="Ver detalles"
                      >
                        <Info className="w-4 h-4 text-blue-400" />
                      </button>
                    </div>
                  </div>

                  <h4 className="text-lg font-black text-white group-hover:text-blue-300 transition-colors mb-1.5">
                    Mapa Público en Vivo
                  </h4>

                  <p className="text-xs text-slate-400 leading-relaxed mb-6">
                    Seguimiento satelital y tiempos para el público.
                  </p>
                </div>

                <div>
                  <div className="w-full py-3 px-4 rounded-xl bg-slate-800 group-hover:bg-slate-700 text-white font-extrabold text-xs transition-all border border-slate-700 flex items-center justify-center gap-2">
                    <Eye className="w-4 h-4 text-blue-400 stroke-[2.5]" />
                    <span>Ver Mapa del Recorrido</span>
                    <ChevronRight className="w-4 h-4 ml-auto" />
                  </div>
                </div>
              </div>
            </div>

          </div>
        )}

      </div>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-4 text-center text-xs text-slate-600">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>TriJuez Ciclismo · Sistema Oficial de Arbitraje y Cronometraje de Triatlón</span>
          <span>Persistencia en Servidor & Sincronización en Tiempo Real</span>
        </div>
      </footer>

      {/* Modal: Admin PIN Verification */}
      <AdminPinModal
        isOpen={showAdminPinModal}
        onClose={() => setShowAdminPinModal(false)}
        onSuccess={handlePinSuccess}
      />

      {/* Modal: Edit Race Details & Card Customization */}
      <RaceDetailsEditModal
        isOpen={showDetailsEditModal}
        onClose={() => setShowDetailsEditModal(false)}
        raceState={
          activeSelectedRaceId === raceState.id
            ? raceState
            : {
                ...raceState,
                id: currentSelectedRace.id,
                raceName: currentSelectedRace.name,
                raceDate: currentSelectedRace.date,
                raceLocation: currentSelectedRace.location,
                description: currentSelectedRace.description,
                weather: currentSelectedRace.weather,
                organizer: currentSelectedRace.organizer,
                cardThemeColor: currentSelectedRace.cardThemeColor,
              }
        }
        onSave={handleSaveRaceDetails}
      />

      {/* Modal: Competitor Database Loader (PDF, Photos with Gemini AI, Excel, CSV, Text) */}
      <CompetitorDatabaseLoader
        isOpen={showCompetitorLoader}
        onClose={() => setShowCompetitorLoader(false)}
        raceState={
          activeSelectedRaceId === raceState.id
            ? raceState
            : {
                ...raceState,
                id: currentSelectedRace.id,
                raceName: currentSelectedRace.name,
              }
        }
        onImportCompetitors={handleImportAthletes}
      />

      {/* Modal: Create New Race */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold">
                  <Plus className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white">Crear Nueva Carrera</h3>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Nombre de la Carrera / Edición:
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej. Triatlón Bahía de Santander 2026"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Fecha del Evento:
                  </label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Lugar / Sede:
                  </label>
                  <input
                    type="text"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="Ej. Mazatlán"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 text-xs text-slate-300">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cloneCategories}
                    onChange={(e) => setCloneCategories(e.target.checked)}
                    className="rounded bg-slate-900 border-slate-700 text-emerald-500 focus:ring-0"
                  />
                  <span>Inicializar con categorías estándar (Olímpico, Sprint, Media Dist.)</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-2 text-xs text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl transition-colors shadow-md shadow-emerald-500/20"
                >
                  Crear y Abrir Carrera
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Duplicate Race */}
      {raceToDuplicate && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-2">Duplicar Carrera</h3>
            <p className="text-xs text-slate-400 mb-4">
              Crea una copia con los mismos checkpoints, distancias y categorías para un nuevo evento.
            </p>
            <input
              type="text"
              value={dupNameInput}
              onChange={(e) => setDupNameInput(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs mb-4 focus:outline-none focus:border-emerald-500"
              placeholder="Nombre de la nueva carrera"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setRaceToDuplicate(null)}
                className="px-3.5 py-1.5 text-xs text-slate-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  if (dupNameInput.trim()) {
                    onDuplicateRace(raceToDuplicate.id, dupNameInput.trim());
                    setRaceToDuplicate(null);
                    showFeedback('¡Carrera duplicada con éxito!');
                  }
                }}
                className="px-4 py-2 text-xs font-bold bg-emerald-500 text-slate-950 rounded-xl hover:bg-emerald-400 transition-colors"
              >
                Duplicar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete Race */}
      {raceToDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-2">¿Eliminar Carrera?</h3>
            <p className="text-xs text-slate-300 mb-4 leading-relaxed">
              ¿Seguro que deseas eliminar <strong>"{raceToDelete.name}"</strong>? Se borrarán sus datos y registros de paso asociados.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setRaceToDelete(null)}
                className="px-3.5 py-1.5 text-xs text-slate-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  onDeleteRace(raceToDelete.id);
                  setRaceToDelete(null);
                  showFeedback('Carrera eliminada.');
                }}
                className="px-4 py-2 text-xs font-bold bg-rose-500 text-white rounded-xl hover:bg-rose-400 transition-colors"
              >
                Eliminar Definitivamente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Interactive Information & Technical Profile Popover */}
      {infoModalContent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800 mb-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0 mt-0.5">
                  <Info className="w-5 h-5" />
                </div>
                <div>
                  {infoModalContent.badge && (
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded">
                      {infoModalContent.badge}
                    </span>
                  )}
                  <h3 className="text-base font-black text-white mt-1">
                    {infoModalContent.title}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInfoModalContent(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                title="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800/80 text-xs text-slate-200 leading-relaxed">
                {infoModalContent.description}
              </div>

              {infoModalContent.bulletPoints && infoModalContent.bulletPoints.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block px-1">
                    Aspectos Técnicos y Operativos
                  </span>
                  <div className="space-y-1.5">
                    {infoModalContent.bulletPoints.map((pt, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950/50 border border-slate-800/60 text-xs text-slate-300"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span className="leading-snug">{pt}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 pt-3 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setInfoModalContent(null)}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all shadow-md shadow-indigo-600/20 cursor-pointer active:scale-95"
              >
                Cerrar Información
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
