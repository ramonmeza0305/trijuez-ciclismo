/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useRealtimeRace } from './hooks/useRealtimeRace.ts';
import { Header } from './components/Header.tsx';
import { NavigationDrawer } from './components/NavigationDrawer.tsx';
import { RaceLobbyView } from './components/RaceLobbyView.tsx';
import { FastKeypadView } from './components/FastKeypadView.tsx';
import { ArbitrationMatrixView } from './components/ArbitrationMatrixView.tsx';
import { StandingsView } from './components/StandingsView.tsx';
import { RouteCheckpointsView } from './components/RouteCheckpointsView.tsx';
import { InteractiveRouteMapView } from './components/InteractiveRouteMapView.tsx';
import { CompetitorsView } from './components/CompetitorsView.tsx';
import { RaceManagerModal } from './components/RaceManagerModal.tsx';
import { StartTimeModal } from './components/StartTimeModal.tsx';
import { RaceDetailsEditModal } from './components/RaceDetailsEditModal.tsx';
import { UserRole } from './types/triathlon.ts';
import { Eye, Shield, CloudOff, RefreshCw, ArrowLeft } from 'lucide-react';

export default function App() {
  // Check if opened via QR Code / public spectator link (?view=public)
  const [isPublicView, setIsPublicView] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('view') === 'public' || params.get('mode') === 'public' || params.get('spectator') === 'true';
  });

  // Current user role: 'keypad_judge' (capturador), 'admin' (administrador con PIN), 'public_spectator' (mapa público)
  const [userRole, setUserRole] = useState<UserRole>(() => {
    if (typeof window === 'undefined') return 'keypad_judge';
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'public' || params.get('mode') === 'public' || params.get('spectator') === 'true') {
      return 'public_spectator';
    }
    const saved = localStorage.getItem('trijuez_user_role');
    if (saved === 'admin' || saved === 'keypad_judge' || saved === 'public_spectator') {
      return saved as UserRole;
    }
    return 'keypad_judge';
  });

  // Current screen mode: 'lobby' (welcome/race selection) or 'app' (active race workstation)
  const [currentView, setCurrentView] = useState<'lobby' | 'app'>(() => {
    if (typeof window === 'undefined') return 'lobby';
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'public' || params.get('mode') === 'public') {
      return 'app';
    }
    const saved = localStorage.getItem('trijuez_current_view');
    if (saved === 'app' || saved === 'lobby') {
      return saved;
    }
    return 'lobby';
  });

  const [showDrawer, setShowDrawer] = useState<boolean>(false);
  const [showRaceManager, setShowRaceManager] = useState<boolean>(false);
  const [showStartTimeModal, setShowStartTimeModal] = useState<boolean>(false);
  const [showRaceDetailsModal, setShowRaceDetailsModal] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<'keypad' | 'matrix' | 'standings' | 'route' | 'map' | 'competitors'>(() => {
    if (typeof window === 'undefined') return 'keypad';
    const saved = localStorage.getItem('trijuez_active_tab');
    if (saved && ['keypad', 'matrix', 'standings', 'route', 'map', 'competitors'].includes(saved)) {
      return saved as 'keypad' | 'matrix' | 'standings' | 'route' | 'map' | 'competitors';
    }
    return 'keypad';
  });

  // Automatically save current view and active tab to restore session on page refresh
  useEffect(() => {
    try {
      localStorage.setItem('trijuez_current_view', currentView);
    } catch {}
  }, [currentView]);

  useEffect(() => {
    try {
      localStorage.setItem('trijuez_active_tab', activeTab);
    } catch {}
  }, [activeTab]);

  const {
    raceState,
    isConnected,
    connectedJudges,
    offlinePendingCount,
    savedRaces,
    activeCheckpointId,
    setActiveCheckpointId,
    judgeName,
    setJudgeName,
    lastPassSummary,
    recordPass,
    deleteRecord,
    addCompetitor,
    updateCompetitor,
    deleteCompetitor,
    clearAllCompetitors,
    importCompetitors,
    updateCheckpoints,
    updateCategories,
    updateRouteMap,
    updateRaceConfig,
    resetRecords,
    setStartTime,
    createRace,
    switchRace,
    duplicateRace,
    deleteRace,
    restoreBackup,
  } = useRealtimeRace();

  // Handler when selecting a race and role from Lobby
  const handleSelectRaceFromLobby = (raceId: string, role: UserRole) => {
    switchRace(raceId);
    setUserRole(role);
    try {
      localStorage.setItem('trijuez_user_role', role);
    } catch {
      // ignore localstorage errors
    }

    if (role === 'public_spectator') {
      setIsPublicView(true);
      setActiveTab('map');
    } else if (role === 'admin') {
      setIsPublicView(false);
      setActiveTab('matrix');
    } else {
      setIsPublicView(false);
      setActiveTab('keypad');
    }
    setCurrentView('app');
  };

  const handleCreateRaceFromLobby = (
    name: string,
    date: string,
    location: string,
    cloneCategories?: boolean
  ) => {
    createRace(name, date, location, cloneCategories);
    setUserRole('admin');
    try {
      localStorage.setItem('trijuez_user_role', 'admin');
    } catch {}
    setIsPublicView(false);
    setActiveTab('matrix');
    setCurrentView('app');
  };

  const handleRestoreBackupFromLobby = (restored: typeof raceState) => {
    restoreBackup(restored);
    setUserRole('admin');
    try {
      localStorage.setItem('trijuez_user_role', 'admin');
    } catch {}
    setIsPublicView(false);
    setActiveTab('matrix');
    setCurrentView('app');
  };

  // If user is in the Lobby, render the welcome & race selection screen
  if (currentView === 'lobby') {
    return (
      <RaceLobbyView
        raceState={raceState}
        savedRaces={savedRaces}
        onSelectRace={handleSelectRaceFromLobby}
        onCreateRace={handleCreateRaceFromLobby}
        onDuplicateRace={duplicateRace}
        onDeleteRace={deleteRace}
        onSwitchRace={switchRace}
        onUpdateRaceConfig={updateRaceConfig}
        onImportCompetitors={importCompetitors}
        onOpenStartTimeModal={() => setShowStartTimeModal(true)}
      />
    );
  }

  // Active Workstation Screen
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-slate-950 overflow-x-hidden">
      {/* Offline Pending Synchronization Banner */}
      {offlinePendingCount > 0 && (
        <div className="bg-amber-950/90 border-b border-amber-500/50 px-4 py-2 text-xs flex items-center justify-between text-amber-200">
          <div className="flex items-center gap-2">
            <CloudOff className="w-4 h-4 text-amber-400 animate-pulse" />
            <span className="font-semibold">
              Modo Fuera de Línea ({offlinePendingCount} pases guardados en el móvil):
            </span>
            <span className="text-amber-300 hidden sm:inline">
              Tus capturas están seguras en el almacenamiento local y se sincronizarán en cuanto vuelva la señal celular.
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-amber-300 bg-amber-900/60 px-2 py-0.5 rounded border border-amber-500/30">
            <RefreshCw className="w-3 h-3 animate-spin" />
            <span>Auto-sincronizando</span>
          </div>
        </div>
      )}

      {/* Public Spectator Mode Banner */}
      {isPublicView && (
        <div className="bg-blue-950/80 border-b border-blue-500/40 px-4 py-2 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2 text-blue-300 font-semibold">
            <Eye className="w-4 h-4 text-blue-400 animate-pulse" />
            <span>Modo Público / Espectador — Recorrido Virtual en Vivo</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentView('lobby')}
              className="text-[11px] text-blue-300 hover:text-white flex items-center gap-1.5 transition-colors font-bold bg-blue-900/60 px-2.5 py-1 rounded-lg border border-blue-500/30"
            >
              <Shield className="w-3.5 h-3.5 text-blue-400" />
              <span>Acceso Jueces / Cambiar Perfil</span>
            </button>
          </div>
        </div>
      )}

      {/* Simplified Header with Menu Drawer Trigger & Lobby Link */}
      <Header
        raceState={raceState}
        isConnected={isConnected}
        connectedJudges={connectedJudges}
        offlinePendingCount={offlinePendingCount}
        onOpenDrawer={() => setShowDrawer(true)}
        onGoToLobby={() => setCurrentView('lobby')}
        onOpenStartTimeModal={() => setShowStartTimeModal(true)}
        onOpenRaceDetailsModal={() => setShowRaceDetailsModal(true)}
        activeTab={activeTab}
        activeCheckpointId={activeCheckpointId}
        setActiveCheckpointId={setActiveCheckpointId}
        judgeName={judgeName}
        setJudgeName={setJudgeName}
        userRole={userRole}
      />

      {/* Main Content Area: 100% Focused & Uncluttered */}
      <main className="flex-1 pb-12">
        {activeTab === 'keypad' && (
          <FastKeypadView
            raceState={raceState}
            activeCheckpointId={activeCheckpointId}
            setActiveCheckpointId={setActiveCheckpointId}
            recordPass={recordPass}
            deleteRecord={deleteRecord}
            lastPassSummary={lastPassSummary}
          />
        )}

        {activeTab === 'matrix' && (
          <ArbitrationMatrixView
            raceState={raceState}
            recordPass={recordPass}
            deleteRecord={deleteRecord}
            updateCompetitor={updateCompetitor}
          />
        )}

        {activeTab === 'standings' && (
          <StandingsView
            raceState={raceState}
            onOpenStartTimeModal={() => setShowStartTimeModal(true)}
          />
        )}

        {activeTab === 'route' && (
          <RouteCheckpointsView
            raceState={raceState}
            activeCheckpointId={activeCheckpointId}
            setActiveCheckpointId={setActiveCheckpointId}
            updateCheckpoints={updateCheckpoints}
            setActiveTab={setActiveTab}
          />
        )}

        {activeTab === 'map' && (
          <InteractiveRouteMapView
            raceState={raceState}
            recordPass={recordPass}
            activeCheckpointId={activeCheckpointId}
            setActiveCheckpointId={setActiveCheckpointId}
            updateRouteMap={updateRouteMap}
            isPublicView={isPublicView}
            onTogglePublicView={() => setIsPublicView((prev) => !prev)}
          />
        )}

        {activeTab === 'competitors' && (
          <CompetitorsView
            raceState={raceState}
            addCompetitor={addCompetitor}
            updateCompetitor={updateCompetitor}
            deleteCompetitor={deleteCompetitor}
            clearAllCompetitors={clearAllCompetitors}
            importCompetitors={importCompetitors}
            updateCategories={updateCategories}
            resetRecords={resetRecords}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-3 text-center text-[11px] text-slate-600">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>TriJuez Ciclismo · Sistema Oficial de Arbitraje y Checkpoints</span>
          <span className="font-mono-numbers">
            {raceState.raceName} · Sincronizado vía WebSockets
          </span>
        </div>
      </footer>

      {/* Slide-over Navigation Drawer */}
      <NavigationDrawer
        isOpen={showDrawer}
        onClose={() => setShowDrawer(false)}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        raceState={raceState}
        activeCheckpointId={activeCheckpointId}
        setActiveCheckpointId={setActiveCheckpointId}
        judgeName={judgeName}
        onEditJudgeName={() => {}}
        onOpenStartTimeModal={() => setShowStartTimeModal(true)}
        onOpenRaceManager={() => setShowRaceManager(true)}
        onOpenRaceDetailsModal={() => setShowRaceDetailsModal(true)}
        onGoToLobby={() => setCurrentView('lobby')}
        onTogglePublicView={() => setIsPublicView((prev) => !prev)}
        isConnected={isConnected}
        connectedJudges={connectedJudges}
        userRole={userRole}
      />

      {/* Race Manager and Backup Modal */}
      <RaceManagerModal
        isOpen={showRaceManager}
        onClose={() => setShowRaceManager(false)}
        raceState={raceState}
        savedRaces={savedRaces}
        createRace={createRace}
        switchRace={switchRace}
        duplicateRace={duplicateRace}
        deleteRace={deleteRace}
        restoreBackup={restoreBackup}
      />

      {/* Official Race Start Time Controller Modal */}
      <StartTimeModal
        isOpen={showStartTimeModal}
        onClose={() => setShowStartTimeModal(false)}
        raceState={raceState}
        setStartTime={setStartTime}
      />

      {/* Race Details & Card Personalization Modal */}
      <RaceDetailsEditModal
        isOpen={showRaceDetailsModal}
        onClose={() => setShowRaceDetailsModal(false)}
        raceState={raceState}
        onSave={updateRaceConfig}
      />
    </div>
  );
}
