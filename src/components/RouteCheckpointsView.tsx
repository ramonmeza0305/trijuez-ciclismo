/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  MapPin,
  Flag,
  Radio,
  Plus,
  Edit2,
  Trash2,
  Navigation,
  Compass,
} from 'lucide-react';
import { Checkpoint, RaceState } from '../types/triathlon.ts';
import { soundEffects } from '../utils/audioFeedback.ts';
import {
  CHECKPOINT_LETTERS,
  DEFAULT_CHECKPOINT_COLORS,
  getCheckpointCode,
  getCheckpointColor,
} from '../utils/arbitration.ts';
import { CheckpointBadge } from './CheckpointBadge.tsx';

interface RouteCheckpointsViewProps {
  raceState: RaceState;
  activeCheckpointId: string;
  setActiveCheckpointId: (id: string) => void;
  updateCheckpoints: (checkpoints: Checkpoint[]) => void;
  setActiveTab: (tab: 'keypad' | 'matrix' | 'route' | 'map' | 'competitors') => void;
}

export const RouteCheckpointsView: React.FC<RouteCheckpointsViewProps> = ({
  raceState,
  activeCheckpointId,
  setActiveCheckpointId,
  updateCheckpoints,
  setActiveTab,
}) => {
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [editingCp, setEditingCp] = useState<Checkpoint | null>(null);

  // Form states
  const [code, setCode] = useState<string>('A');
  const [name, setName] = useState<string>('');
  const [km, setKm] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [color, setColor] = useState<string>(DEFAULT_CHECKPOINT_COLORS[0]);

  const sortedCheckpoints = [...raceState.checkpoints].sort((a, b) => a.order - b.order);
  const circuitLapKm = sortedCheckpoints[sortedCheckpoints.length - 1]?.km || 10.0;

  const handleOpenAdd = () => {
    const nextIdx = sortedCheckpoints.length;
    const nextLetter = CHECKPOINT_LETTERS[nextIdx % CHECKPOINT_LETTERS.length] || 'A';
    setCode(nextLetter);
    setName('');
    setKm(String((circuitLapKm + 2.5).toFixed(1)));
    setDescription('');
    setColor(DEFAULT_CHECKPOINT_COLORS[nextIdx % DEFAULT_CHECKPOINT_COLORS.length]);
    setEditingCp(null);
    setShowAddModal(true);
  };

  const handleOpenEdit = (cp: Checkpoint, idx: number) => {
    setEditingCp(cp);
    setCode(getCheckpointCode(cp, idx));
    setName(cp.name);
    setKm(String(cp.km));
    setDescription(cp.description);
    setColor(getCheckpointColor(cp, idx));
    setShowAddModal(true);
  };

  const handleSaveCheckpoint = () => {
    const kmNum = parseFloat(km);
    if (!code.trim() || !name.trim() || isNaN(kmNum)) return;

    const letterCode = code.trim().toUpperCase().slice(0, 2);

    if (editingCp) {
      const updated = raceState.checkpoints.map((c) =>
        c.id === editingCp.id
          ? {
              ...c,
              code: letterCode,
              name: name.trim(),
              km: kmNum,
              description: description.trim(),
              color: color.trim() || undefined,
            }
          : c
      );
      updateCheckpoints(updated);
    } else {
      const newCp: Checkpoint = {
        id: `cp-${Date.now()}`,
        code: letterCode,
        name: name.trim(),
        km: kmNum,
        description: description.trim(),
        order: sortedCheckpoints.length + 1,
        color: color.trim() || undefined,
      };
      updateCheckpoints([...raceState.checkpoints, newCp]);
    }

    setShowAddModal(false);
  };

  const [checkpointToDelete, setCheckpointToDelete] = useState<Checkpoint | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);

  const handleDeleteCheckpoint = (cp: Checkpoint) => {
    if (raceState.checkpoints.length <= 2) {
      setWarningMessage('Un circuito de triatlón requiere al menos 2 puntos de control.');
      setTimeout(() => setWarningMessage(null), 3000);
      return;
    }
    setCheckpointToDelete(cp);
  };

  const confirmDeleteCheckpoint = () => {
    if (!checkpointToDelete) return;
    const id = checkpointToDelete.id;
    const updated = raceState.checkpoints.filter((c) => c.id !== id);
    updateCheckpoints(updated);
    if (activeCheckpointId === id) {
      setActiveCheckpointId(updated[0]?.id || '');
    }
    setCheckpointToDelete(null);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-4 md:py-6">
      {/* View Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Ruta Ciclista & Puntos de Control
            </h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono-numbers">
              Vuelta de {circuitLapKm.toFixed(1)} km
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Circuito cerrado de ciclismo: la prueba inicia en Punto A (Vuelta 1 en curso). Al pasar por B, C, D... y regresar al Punto A, se cumple cada vuelta reglamentaria y se marca la meta final tras completar las vueltas requeridas.
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-4 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl transition-colors flex items-center gap-1.5 self-start sm:self-auto shadow-md"
        >
          <Plus className="w-4 h-4" />
          <span>Añadir Checkpoint</span>
        </button>
      </div>

      {/* Schematic Circuit Track Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 mb-6 shadow-xl">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-3">
          <span className="font-semibold text-slate-200 flex items-center gap-1.5">
            <Compass className="w-4 h-4 text-emerald-400" />
            Perfil Lineal del Circuito por Vuelta
          </span>
          <span className="font-mono-numbers">{circuitLapKm.toFixed(1)} km totales por vuelta</span>
        </div>

        {/* Progress track */}
        <div className="relative py-4">
          {/* Main track line */}
          <div className="h-2 bg-slate-800 rounded-full w-full relative">
            <div className="h-full bg-gradient-to-r from-emerald-500 via-blue-500 to-emerald-400 rounded-full opacity-60" />
          </div>

          {/* Markers along the track line */}
          <div className="relative -mt-4 flex justify-between">
            {sortedCheckpoints.map((cp, idx) => {
              const positionPct = Math.min(100, Math.max(0, (cp.km / (circuitLapKm || 1)) * 100));
              const isCurrent = cp.id === activeCheckpointId;

              return (
                <div
                  key={cp.id}
                  className="flex flex-col items-center"
                  style={{
                    position: idx === 0 ? 'relative' : idx === sortedCheckpoints.length - 1 ? 'relative' : 'relative',
                  }}
                >
                  <button
                    onClick={() => {
                      setActiveCheckpointId(cp.id);
                      soundEffects.playKeyTap();
                    }}
                    className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-xs text-white transition-all shadow-md cursor-pointer ring-2 ${
                      isCurrent
                        ? 'ring-white scale-125 shadow-lg'
                        : 'ring-white/30 hover:scale-110 opacity-90'
                    }`}
                    style={{ backgroundColor: getCheckpointColor(cp, idx) }}
                    title={`Seleccionar Punto ${getCheckpointCode(cp, idx)}: ${cp.name}`}
                  >
                    {getCheckpointCode(cp, idx)}
                  </button>
                  <span className="text-[10px] font-bold text-slate-200 mt-1 whitespace-nowrap">
                    Punto {getCheckpointCode(cp, idx)}
                  </span>
                  <span className="text-[9px] text-slate-400 font-mono-numbers whitespace-nowrap">
                    {cp.km.toFixed(1)} km
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Structured Checkpoints Cards & List (User preference) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sortedCheckpoints.map((cp, index) => {
          const isCurrentStation = cp.id === activeCheckpointId;
          const passesAtThisCp = raceState.records.filter((r) => r.checkpointId === cp.id);
          const lastPass = [...passesAtThisCp].sort((a, b) => b.timestamp - a.timestamp)[0];
          const lastComp = lastPass ? raceState.competitors.find((c) => c.bib === lastPass.bib) : undefined;
          const prevCp = index > 0 ? sortedCheckpoints[index - 1] : null;
          const segmentDist = prevCp ? (cp.km - prevCp.km).toFixed(1) : cp.km.toFixed(1);

          return (
            <div
              key={cp.id}
              className={`rounded-2xl p-4 sm:p-5 border transition-all flex flex-col justify-between shadow-lg ${
                isCurrentStation
                  ? 'bg-slate-900 border-emerald-500/60 ring-1 ring-emerald-500/30'
                  : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div>
                {/* Top badge line */}
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2">
                    <CheckpointBadge checkpoint={cp} index={index} size="md" />
                    <span className="text-xs font-bold font-mono-numbers text-slate-200 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                      Km {cp.km.toFixed(1)}
                    </span>
                    {index > 0 && (
                      <span className="text-[10px] text-slate-400 font-mono-numbers">
                        (+{segmentDist} km desde {getCheckpointCode(prevCp, index - 1)})
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEdit(cp, index)}
                      className="p-1.5 text-slate-400 hover:text-white rounded transition-colors"
                      title="Editar checkpoint"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteCheckpoint(cp)}
                      className="p-1.5 text-slate-400 hover:text-rose-400 rounded transition-colors"
                      title="Eliminar checkpoint"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* CP Title & Description */}
                <h3 className="text-base sm:text-lg font-bold text-white mb-1">
                  {cp.name}
                </h3>
                <p className="text-xs text-slate-400 mb-4">
                  {cp.description || 'Punto de control intermedio para verificación de ruta.'}
                </p>

                {/* Telemetry info */}
                <div className="grid grid-cols-2 gap-2 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800/80 mb-4 text-xs">
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">
                      Atletas Capturados
                    </div>
                    <div className="text-lg font-extrabold text-white font-mono-numbers mt-0.5">
                      {passesAtThisCp.length}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">
                      Último Cruce
                    </div>
                    <div className="text-xs font-bold text-emerald-400 font-mono-numbers mt-1 truncate">
                      {lastPass ? (
                        <span>#{lastPass.bib} · {lastPass.timeFormatted.split('.')[0]}</span>
                      ) : (
                        <span className="text-slate-600 font-normal">Sin pasos</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Station action button */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                {isCurrentStation ? (
                  <span className="text-xs text-emerald-400 font-bold flex items-center gap-1.5">
                    <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                    Estación activa de tu dispositivo
                  </span>
                ) : (
                  <button
                    onClick={() => {
                      setActiveCheckpointId(cp.id);
                      soundEffects.playKeyTap();
                    }}
                    className="text-xs text-slate-300 hover:text-white font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Navigation className="w-3.5 h-3.5 text-slate-400" />
                    <span>Asignar este punto a mi dispositivo</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    setActiveCheckpointId(cp.id);
                    setActiveTab('keypad');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition-colors"
                >
                  Capturar aquí
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Add/Edit Checkpoint */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <CheckpointBadge
                  code={code.toUpperCase().slice(0, 2) || 'A'}
                  color={color}
                  size="lg"
                />
                <div>
                  <h3 className="text-base font-bold text-white leading-tight">
                    {editingCp ? 'Editar Punto de Control' : 'Nuevo Checkpoint de Ciclismo'}
                  </h3>
                  <span className="text-xs text-slate-400">
                    Punto {code.toUpperCase().slice(0, 2) || 'A'} · Circuito de Triatlón
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-4 mb-5">
              {/* Letter identifier selection */}
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Identificador de Letra (A, B, C...):
                </label>
                <div className="flex items-center gap-1.5 flex-wrap mb-2">
                  {CHECKPOINT_LETTERS.slice(0, 8).map((letter) => (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => setCode(letter)}
                      className={`w-8 h-8 rounded-full font-black text-xs transition-all ${
                        code.toUpperCase() === letter
                          ? 'bg-white text-slate-950 ring-2 ring-emerald-400 scale-110 shadow-md'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {letter}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  maxLength={2}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-white text-xs font-bold font-mono-numbers focus:border-emerald-500 uppercase"
                  placeholder="Ej. A, B, C"
                />
              </div>

              {/* Distinct Circle Color Picker */}
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Color distintivo del círculo:
                </label>
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  {DEFAULT_CHECKPOINT_COLORS.map((paletteColor) => (
                    <button
                      key={paletteColor}
                      type="button"
                      onClick={() => setColor(paletteColor)}
                      className={`w-7 h-7 rounded-full transition-transform ${
                        color.toLowerCase() === paletteColor.toLowerCase()
                          ? 'ring-2 ring-white scale-125 shadow-lg'
                          : 'ring-1 ring-white/20 hover:scale-110'
                      }`}
                      style={{ backgroundColor: paletteColor }}
                      title={paletteColor}
                    />
                  ))}
                  {/* Custom color input */}
                  <label
                    className="w-7 h-7 rounded-full border border-slate-600 cursor-pointer overflow-hidden relative flex items-center justify-center hover:scale-105"
                    title="Color personalizado"
                  >
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="opacity-0 absolute inset-0 cursor-pointer"
                    />
                    <span
                      className="w-full h-full block"
                      style={{ backgroundColor: color }}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Nombre del Punto / Referencia
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:border-emerald-500"
                  placeholder="Ej. Retorno Norte / Faro"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Kilómetro en el Circuito (Km)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={km}
                  onChange={(e) => setKm(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs font-mono-numbers focus:border-emerald-500"
                  placeholder="4.8"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Descripción o notas para el juez
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:border-emerald-500"
                  placeholder="Ej. Giro de 180° con boya roja y repecho."
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setShowAddModal(false)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveCheckpoint}
                className="px-4 py-2 text-xs font-bold bg-emerald-500 text-slate-950 rounded-lg hover:bg-emerald-400 transition-colors"
              >
                Guardar Checkpoint
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Confirm Delete Checkpoint */}
      {checkpointToDelete && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-sm w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-2">
              ¿Eliminar {checkpointToDelete.code}?
            </h3>
            <p className="text-xs text-slate-300 mb-4 leading-relaxed">
              ¿Seguro que deseas eliminar el punto de control <strong>"{checkpointToDelete.name}"</strong> (Km {checkpointToDelete.km})?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setCheckpointToDelete(null)}
                className="px-3.5 py-1.5 text-xs text-slate-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                onClick={confirmDeleteCheckpoint}
                className="px-4 py-2 text-xs font-bold bg-rose-500 hover:bg-rose-400 text-white rounded-lg transition-colors"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Warning Message */}
      {warningMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 border border-rose-500/50 text-rose-300 px-4 py-3 rounded-2xl shadow-2xl text-xs font-semibold animate-in slide-in-from-bottom-2 duration-200">
          {warningMessage}
        </div>
      )}
    </div>
  );
};
