/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  FolderKanban,
  Plus,
  Download,
  Upload,
  Copy,
  Trash2,
  Check,
  Calendar,
  MapPin,
  Users,
  CheckCircle2,
  X,
  FileJson,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { RaceState, SavedRaceSummary } from '../types/triathlon.ts';

interface RaceManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  raceState: RaceState;
  savedRaces: SavedRaceSummary[];
  createRace: (name: string, date: string, location: string, cloneCategories?: boolean) => void;
  switchRace: (raceId: string) => void;
  duplicateRace: (sourceRaceId: string, newName: string) => void;
  deleteRace: (raceId: string) => void;
  restoreBackup: (state: RaceState) => void;
}

export const RaceManagerModal: React.FC<RaceManagerModalProps> = ({
  isOpen,
  onClose,
  raceState,
  savedRaces,
  createRace,
  switchRace,
  duplicateRace,
  deleteRace,
  restoreBackup,
}) => {
  const [tab, setTab] = useState<'list' | 'create' | 'backup'>('list');

  // Create form state
  const [newName, setNewName] = useState<string>('');
  const [newDate, setNewDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [newLocation, setNewLocation] = useState<string>('');
  const [cloneCategories, setCloneCategories] = useState<boolean>(true);

  // Duplication modal state
  const [raceToDuplicate, setRaceToDuplicate] = useState<SavedRaceSummary | null>(null);
  const [duplicateNameInput, setDuplicateNameInput] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [raceToDelete, setRaceToDelete] = useState<SavedRaceSummary | null>(null);

  if (!isOpen) return null;

  const showStatus = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleCreate = () => {
    if (!newName.trim()) return;
    createRace(newName.trim(), newDate, newLocation.trim(), cloneCategories);
    setNewName('');
    showStatus('¡Nueva carrera creada y activada!');
    setTab('list');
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
    showStatus('Respaldo descargado exitosamente a tu dispositivo.');
  };

  const handleRestoreFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = JSON.parse(text) as RaceState;
        if (parsed && parsed.raceName && Array.isArray(parsed.checkpoints)) {
          restoreBackup(parsed);
          showStatus(`¡Carrera "${parsed.raceName}" restaurada con éxito!`);
          setTab('list');
        } else {
          showStatus('Error: El archivo no tiene el formato válido de respaldo de TriJuez.');
        }
      } catch (err) {
        showStatus('Error: No se pudo leer el archivo de respaldo JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-2xl w-full p-5 sm:p-7 shadow-2xl relative max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                Gestor de Carreras & Respaldo de Base de Datos
              </h2>
              <span className="text-xs text-slate-400">
                Guarda múltiples eventos, descarga respaldos y asegura la persistencia en servidor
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

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 pt-4 pb-3 shrink-0">
          <button
            onClick={() => setTab('list')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              tab === 'list'
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Carreras Guardadas ({savedRaces.length || 1})</span>
          </button>

          <button
            onClick={() => setTab('create')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              tab === 'create'
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nueva Carrera</span>
          </button>

          <button
            onClick={() => setTab('backup')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              tab === 'backup'
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>Respaldar / Restaurar</span>
          </button>
        </div>

        {/* Feedback message */}
        {statusMessage && (
          <div className="mb-3 px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-100">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Body content based on tab */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-3 custom-scrollbar">
          {tab === 'list' && (
            <div className="space-y-2.5">
              {savedRaces.length === 0 ? (
                /* Fallback if list not populated yet, show current race */
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-white block">{raceState.raceName}</span>
                    <span className="text-[11px] text-slate-400">
                      {raceState.raceDate} · {raceState.competitors.length} atletas · {raceState.records.length} pasos
                    </span>
                  </div>
                  <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Activa</span>
                  </span>
                </div>
              ) : (
                savedRaces.map((r) => {
                  const isActive = (raceState.id && raceState.id === r.id) || (!raceState.id && r.id === 'race-default');

                  return (
                    <div
                      key={r.id}
                      className={`p-3.5 sm:p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isActive
                          ? 'bg-slate-950 border-emerald-500/60 ring-1 ring-emerald-500/20'
                          : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-bold text-white">{r.name}</span>
                          {isActive && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-extrabold text-[10px]">
                              Activa Ahora
                            </span>
                          )}
                          {r.hasMap && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 border border-slate-700">
                              🗺️ Con Mapa
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-slate-500" />
                            <span>{r.date}</span>
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-500" />
                            <span>{r.location || 'Circuito'}</span>
                          </span>
                          <span className="flex items-center gap-1 font-mono-numbers">
                            <Users className="w-3 h-3 text-slate-500" />
                            <span>{r.athletesCount} atletas</span>
                          </span>
                          <span className="font-mono-numbers text-slate-500">
                            {r.passesCount} pasos
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                        {!isActive ? (
                          <button
                            onClick={() => {
                              switchRace(r.id);
                              showStatus(`Se activó "${r.name}"`);
                            }}
                            className="px-3 py-1.5 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl transition-colors flex items-center gap-1.5"
                          >
                            <span>Cargar Carrera</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : null}

                        <button
                          onClick={() => {
                            setRaceToDuplicate(r);
                            setDuplicateNameInput(`${r.name} (Copia)`);
                          }}
                          className="p-2 text-slate-400 hover:text-white rounded-lg bg-slate-800 transition-colors"
                          title="Duplicar carrera y mapa"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>

                        {savedRaces.length > 1 && !isActive && (
                          <button
                            onClick={() => setRaceToDelete(r)}
                            className="p-2 text-slate-400 hover:text-rose-400 rounded-lg bg-slate-800 transition-colors"
                            title="Eliminar carrera"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'create' && (
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Nombre de la Carrera / Edición:
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej. Triatlón Playitas 2026"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs sm:text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Fecha del Evento:
                  </label>
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Ubicación / Sede:
                  </label>
                  <input
                    type="text"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="Ej. Malecón y Zona Playitas"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 pt-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={cloneCategories}
                  onChange={(e) => setCloneCategories(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-500 bg-slate-900 border-slate-700"
                />
                <span>Copiar categorías, reglas de vueltas y mapa de la carrera actual</span>
              </label>

              <div className="pt-3 border-t border-slate-800 flex justify-end">
                <button
                  onClick={handleCreate}
                  disabled={!newName.trim()}
                  className="px-4 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 rounded-xl transition-colors shadow-md shadow-emerald-500/20"
                >
                  Crear y Activar Carrera
                </button>
              </div>
            </div>
          )}

          {tab === 'backup' && (
            <div className="space-y-4">
              {/* Download Backup Card */}
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Download className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      Descargar Respaldo Completo (.json)
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Exporta un archivo seguro con el mapa oficial en alta resolución, las coordenadas de los pines, toda la base de datos de atletas y los registros de paso capturados.
                  </p>
                </div>
                <button
                  onClick={handleDownloadBackup}
                  className="px-4 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl transition-colors shrink-0 shadow-md shadow-emerald-500/20 flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar Respaldo</span>
                </button>
              </div>

              {/* Restore Backup Card */}
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Upload className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      Restaurar desde Archivo (.json)
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Carga un archivo de respaldo previo para restaurar una carrera anterior o sincronizarla en este dispositivo.
                  </p>
                </div>
                <label className="px-4 py-2 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl transition-colors shrink-0 cursor-pointer flex items-center gap-1.5">
                  <Upload className="w-4 h-4 text-amber-400" />
                  <span>Seleccionar Archivo</span>
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleRestoreFile(file);
                    }}
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Modal: Confirm Delete Race */}
        {raceToDelete && (
          <div className="fixed inset-0 z-60 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 shadow-2xl">
              <h3 className="text-base font-bold text-white mb-2">
                ¿Eliminar {raceToDelete.name}?
              </h3>
              <p className="text-xs text-slate-300 mb-4 leading-relaxed">
                ¿Seguro que deseas eliminar esta carrera guardada? Esta acción no se puede deshacer.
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
                    deleteRace(raceToDelete.id);
                    setRaceToDelete(null);
                    showStatus('Carrera eliminada.');
                  }}
                  className="px-4 py-2 text-xs font-bold bg-rose-500 hover:bg-rose-400 text-white rounded-xl transition-colors"
                >
                  Eliminar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Duplicate Race */}
        {raceToDuplicate && (
          <div className="fixed inset-0 z-60 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 shadow-2xl">
              <h3 className="text-base font-bold text-white mb-2">
                Duplicar Carrera
              </h3>
              <p className="text-xs text-slate-300 mb-3 leading-relaxed">
                Ingresa el nombre para la nueva copia (incluirá mapa, checkpoints y categorías):
              </p>
              <input
                type="text"
                value={duplicateNameInput}
                onChange={(e) => setDuplicateNameInput(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs sm:text-sm mb-4 focus:border-emerald-500 focus:outline-none"
                placeholder="Nombre de la nueva carrera"
                autoFocus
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
                    if (duplicateNameInput.trim()) {
                      duplicateRace(raceToDuplicate.id, duplicateNameInput.trim());
                      showStatus(`Carrera duplicada como "${duplicateNameInput.trim()}"`);
                      setRaceToDuplicate(null);
                    }
                  }}
                  disabled={!duplicateNameInput.trim()}
                  className="px-4 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 rounded-xl transition-colors"
                >
                  Duplicar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
