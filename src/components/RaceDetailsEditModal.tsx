/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Trophy,
  Calendar,
  MapPin,
  CloudSun,
  Timer,
  FileText,
  Palette,
  Check,
  Building,
  Sparkles,
  Shield,
} from 'lucide-react';
import { RaceState } from '../types/triathlon.ts';
import { soundEffects } from '../utils/audioFeedback.ts';

interface RaceDetailsEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  raceState: RaceState;
  onSave: (details: Partial<RaceState>) => void;
}

export const THEME_COLORS = [
  { id: 'indigo', name: 'Índigo Deportivo (Oficial)', hex: '#6366f1', ring: 'ring-indigo-500', bg: 'bg-indigo-500' },
  { id: 'violet', name: 'Púrpura Real', hex: '#8b5cf6', ring: 'ring-violet-500', bg: 'bg-violet-500' },
  { id: 'cyan', name: 'Cyan Eléctrico', hex: '#06b6d4', ring: 'ring-cyan-500', bg: 'bg-cyan-500' },
  { id: 'rose', name: 'Rojo Competición', hex: '#ef4444', ring: 'ring-rose-500', bg: 'bg-rose-500' },
  { id: 'slate', name: 'Carbón Titanio', hex: '#475569', ring: 'ring-slate-400', bg: 'bg-slate-600' },
  { id: 'amber', name: 'Ámbar Dorado', hex: '#f59e0b', ring: 'ring-amber-500', bg: 'bg-amber-500' },
  { id: 'emerald', name: 'Esmeralda', hex: '#10b981', ring: 'ring-emerald-500', bg: 'bg-emerald-500' },
];

const WEATHER_PRESETS = [
  '24°C · Despejado y soleado',
  '22°C · Parcialmente nublado',
  '19°C · Nublado fresco',
  '21°C · Viento lateral 15 km/h',
  '18°C · Lluvia ligera en circuito',
  '27°C · Calor y humedad alta',
];

export const RaceDetailsEditModal: React.FC<RaceDetailsEditModalProps> = ({
  isOpen,
  onClose,
  raceState,
  onSave,
}) => {
  const [name, setName] = useState<string>('');
  const [date, setDate] = useState<string>('');
  const [location, setLocation] = useState<string>('');
  const [organizer, setOrganizer] = useState<string>('');
  const [weather, setWeather] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [cardThemeColor, setCardThemeColor] = useState<string>('#6366f1');
  const [hasCustomStartTime, setHasCustomStartTime] = useState<boolean>(false);
  const [startTimeInput, setStartTimeInput] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setName(raceState.raceName || '');
      setDate(raceState.raceDate || new Date().toISOString().split('T')[0]);
      setLocation(raceState.raceLocation || '');
      setOrganizer(raceState.organizer || 'Comité Organizador de Triatlón');
      setWeather(raceState.weather || '23°C · Despejado y brisa suave');
      setDescription(
        raceState.description ||
          'Circuito cerrado de ciclismo sobre asfalto. Zona de transición Box T1 activa.'
      );
      setCardThemeColor(raceState.cardThemeColor || '#6366f1');

      if (raceState.startTime) {
        setHasCustomStartTime(true);
        const d = new Date(raceState.startTime);
        const hours = String(d.getHours()).padStart(2, '0');
        const minutes = String(d.getMinutes()).padStart(2, '0');
        setStartTimeInput(`${hours}:${minutes}`);
      } else {
        setHasCustomStartTime(false);
        setStartTimeInput('08:00');
      }
    }
  }, [isOpen, raceState]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    let computedStartTime = raceState.startTime;
    if (hasCustomStartTime && startTimeInput) {
      const [h, m] = startTimeInput.split(':').map(Number);
      const d = raceState.startTime ? new Date(raceState.startTime) : new Date();
      d.setHours(h || 0, m || 0, 0, 0);
      computedStartTime = d.getTime();
    } else if (!hasCustomStartTime) {
      computedStartTime = null;
    }

    onSave({
      raceName: name.trim(),
      raceDate: date,
      raceLocation: location.trim(),
      organizer: organizer.trim(),
      weather: weather.trim(),
      description: description.trim(),
      cardThemeColor,
      startTime: computedStartTime,
      isLive: computedStartTime !== null,
    });

    soundEffects.playSuccessBeep();
    onClose();
  };

  const handleSetCurrentTime = () => {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    setStartTimeInput(`${hours}:${minutes}`);
    setHasCustomStartTime(true);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh]">
        {/* Header */}
        <div
          className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between shrink-0"
          style={{ backgroundColor: `${cardThemeColor}15` }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold shadow-md"
              style={{ backgroundColor: cardThemeColor }}
            >
              <Trophy className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-base font-black text-white leading-tight">
                  Redacción & Edición Completa de la Carrera
                </h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-extrabold uppercase border border-amber-500/30">
                  Juez Árbitro
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Los datos redactados aquí se sincronizan en la nube para los Capturadores y el Mapa Público
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 custom-scrollbar">
          
          {/* Live Card Preview */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" style={{ color: cardThemeColor }} />
                <span>Previsualización en Vivo de la Portada Oficial</span>
              </span>
              <span className="text-[10px] text-slate-500">Visible en Lobby y Seguimiento Público</span>
            </div>

            <div
              className="bg-slate-950 border-2 rounded-2xl p-4 sm:p-5 shadow-lg transition-all"
              style={{
                borderColor: `${cardThemeColor}80`,
                boxShadow: `0 10px 25px -5px ${cardThemeColor}20`,
              }}
            >
              <div className="flex items-start justify-between gap-3 mb-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className="px-2.5 py-0.5 rounded text-[10px] font-black uppercase text-white tracking-wide shadow-sm"
                      style={{ backgroundColor: cardThemeColor }}
                    >
                      {organizer || 'Triatlón Oficial'}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      {date}
                    </span>
                  </div>
                  <h4 className="text-base sm:text-lg font-black text-white">
                    {name || 'Nombre de la Carrera'}
                  </h4>
                </div>
                <div
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: cardThemeColor }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 mb-3 pt-1 border-t border-slate-900">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" style={{ color: cardThemeColor }} />
                  <span>{location || 'Ubicación pendiente'}</span>
                </span>
                <span className="flex items-center gap-1">
                  <CloudSun className="w-3.5 h-3.5 text-amber-400" />
                  <span>{weather || 'Clima no especificado'}</span>
                </span>
                <span className="flex items-center gap-1 font-mono-numbers">
                  <Timer className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    {hasCustomStartTime ? `Disparo: ${startTimeInput}` : 'Disparo: Pendiente'}
                  </span>
                </span>
              </div>

              <p className="text-xs text-slate-400 italic line-clamp-2">
                "{description || 'Sin notas adicionales.'}"
              </p>
            </div>

            <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2">
              <Shield className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong>Edición Central de la Carrera:</strong> Los datos y especificaciones que redactes aquí configuran la presentación oficial y se actualizan al instante en la nube para los puestos de control y el mapa público.
              </span>
            </div>
          </div>

          {/* Theme Color Selector */}
          <div>
            <label className="text-xs font-bold text-slate-300 block mb-2 flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-emerald-400" />
              <span>Color de Personalización de la Tarjeta</span>
            </label>
            <div className="flex items-center gap-2.5 flex-wrap">
              {THEME_COLORS.map((thm) => {
                const isSelected = cardThemeColor.toLowerCase() === thm.hex.toLowerCase();
                return (
                  <button
                    key={thm.id}
                    type="button"
                    onClick={() => {
                      setCardThemeColor(thm.hex);
                      soundEffects.playKeyTap();
                    }}
                    className={`h-9 px-3 rounded-xl border flex items-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'ring-2 ring-white scale-105 shadow-md text-white'
                        : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                    style={{
                      borderColor: isSelected ? thm.hex : undefined,
                      backgroundColor: isSelected ? `${thm.hex}25` : undefined,
                    }}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: thm.hex }}
                    />
                    <span>{thm.name}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Race Name & Organizer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1.5">
                Nombre del Evento *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Campeonato Nacional de Triatlón"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white text-xs font-semibold focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1.5 flex items-center gap-1">
                <Building className="w-3.5 h-3.5 text-slate-400" />
                <span>Organizador / Club</span>
              </label>
              <input
                type="text"
                value={organizer}
                onChange={(e) => setOrganizer(e.target.value)}
                placeholder="Ej. Federación de Triatlón / Club Costero"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Date & Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1.5 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Fecha Oficial</span>
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white text-xs font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1.5 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                <span>Lugar / Sede del Circuito</span>
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ej. Marina Costera, Circuito Norte"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Start Time Controller */}
          <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-amber-400" />
                <span>Hora Oficial de Disparo / Inicio de Carrera</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSetCurrentTime}
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-emerald-400 font-bold transition-colors"
                >
                  Hora actual
                </button>
                <button
                  type="button"
                  onClick={() => setHasCustomStartTime(false)}
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-400 hover:text-white transition-colors"
                >
                  Pendiente
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="time"
                value={startTimeInput}
                onChange={(e) => {
                  setStartTimeInput(e.target.value);
                  setHasCustomStartTime(true);
                }}
                className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-sm font-mono focus:outline-none focus:border-emerald-500"
              />
              <span className="text-xs text-slate-400">
                {hasCustomStartTime
                  ? 'El cronómetro oficial correrá automáticamente desde esta hora'
                  : 'Sin disparo aún (aparecerá como "Pendiente" en el encabezado)'}
              </span>
            </div>
          </div>

          {/* Weather & Meteorological Conditions */}
          <div>
            <label className="text-xs font-bold text-slate-300 block mb-1.5 flex items-center gap-1.5">
              <CloudSun className="w-4 h-4 text-amber-400" />
              <span>Condiciones Meteorológicas & Clima</span>
            </label>
            <input
              type="text"
              value={weather}
              onChange={(e) => setWeather(e.target.value)}
              placeholder="Ej. 24°C · Despejado, viento ligero 10 km/h"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white text-xs mb-2 focus:outline-none focus:border-emerald-500"
            />
            {/* Quick Presets */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] text-slate-500">Accesos rápidos:</span>
              {WEATHER_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setWeather(preset)}
                  className="px-2 py-0.5 rounded-lg text-[10px] bg-slate-950 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* General Description & Circuit Notes */}
          <div>
            <label className="text-xs font-bold text-slate-300 block mb-1.5 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-slate-400" />
              <span>Detalles Generales del Evento & Notas del Circuito</span>
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Información sobre el asfalto, recomendaciones técnicas, hidratación, etc."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white text-xs leading-relaxed focus:outline-none focus:border-emerald-500"
            />
          </div>
        </form>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/80 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="px-5 py-2.5 rounded-xl text-xs font-black text-white transition-all shadow-md active:scale-95 flex items-center gap-2 cursor-pointer hover:brightness-110"
            style={{
              backgroundColor: cardThemeColor,
              boxShadow: `0 4px 14px 0 ${cardThemeColor}40`,
            }}
          >
            <Check className="w-4 h-4 stroke-[3]" />
            <span>Subir y Sincronizar en la Nube (Tiempo Real)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
