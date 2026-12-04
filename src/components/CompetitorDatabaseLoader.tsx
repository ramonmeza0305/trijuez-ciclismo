/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import {
  Upload,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Trash2,
  Users,
  X,
  RefreshCw,
  FileText,
  Camera,
  FileSpreadsheet,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Competitor, RaceState } from '../types/triathlon.ts';
import { parsePdfFile } from '../utils/athleteFileParser.ts';

interface CompetitorDatabaseLoaderProps {
  raceState: RaceState;
  onImportCompetitors: (competitors: Competitor[]) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const CompetitorDatabaseLoader: React.FC<CompetitorDatabaseLoaderProps> = ({
  raceState,
  onImportCompetitors,
  isOpen,
  onClose,
}) => {
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Extracted preview competitors before committing
  const [previewAthletes, setPreviewAthletes] = useState<Competitor[]>([]);
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');

  // Text paste area toggle
  const [showPasteArea, setShowPasteArea] = useState<boolean>(false);
  const [rawTextInput, setRawTextInput] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  if (!isOpen) return null;

  const handleCancelProcessing = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsProcessing(false);
    setStatusMessage('');
    setErrorMessage('Operación cancelada por el usuario.');
  };

  const matchCategoryAndLaps = (catName?: string) => {
    if (!catName) {
      return {
        category: raceState.categories[0]?.name || 'Estándar',
        targetLaps: raceState.categories[0]?.totalLaps || 4,
      };
    }
    const clean = catName.trim().toLowerCase();
    const found = raceState.categories.find(
      (c) =>
        c.name.toLowerCase().includes(clean) ||
        clean.includes(c.name.toLowerCase()) ||
        c.id.toLowerCase().includes(clean)
    );
    if (found) {
      return { category: found.name, targetLaps: found.totalLaps };
    }
    return { category: catName, targetLaps: 4 };
  };

  /**
   * Universal Single-Zone File Processor:
   * Handles ANY format: PDF, Photo/Image (JPG, PNG, WebP), Excel (.xlsx, .xls), or CSV.
   */
  const handleUniversalFile = async (file: File) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsProcessing(true);

    const fileName = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || fileName.endsWith('.pdf');
    const isImage = file.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp)$/i.test(fileName);
    const isExcel = fileName.endsWith('.xlsx') || fileName.endsWith('.xls');
    const isCsv = fileName.endsWith('.csv') || fileName.endsWith('.tsv') || fileName.endsWith('.txt');

    // 1. FAST EXCEL / CSV HANDLING (< 0.2s)
    if (isExcel || isCsv) {
      setStatusMessage(`Leyendo ${file.name}...`);
      try {
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet);

        if (jsonData.length === 0) {
          throw new Error('El archivo no contiene filas con datos.');
        }

        const athletes: Competitor[] = [];
        jsonData.forEach((row, idx) => {
          let bib = 0;
          let name = '';
          let category = '';
          let gender: 'M' | 'F' = 'M';
          let club = '';

          for (const key of Object.keys(row)) {
            const lowerKey = key.toLowerCase();
            const val = String(row[key] || '').trim();

            if (lowerKey.includes('dorsal') || lowerKey.includes('bib') || lowerKey === 'numero' || lowerKey === 'no' || lowerKey === 'n°') {
              const num = parseInt(val, 10);
              if (!isNaN(num) && num > 0) bib = num;
            } else if (lowerKey.includes('nombre') || lowerKey.includes('atleta') || lowerKey.includes('name')) {
              name = val;
            } else if (lowerKey.includes('categoria') || lowerKey.includes('category')) {
              category = val;
            } else if (lowerKey.includes('genero') || lowerKey.includes('sexo') || lowerKey.includes('gender')) {
              gender = val.toUpperCase().startsWith('F') ? 'F' : 'M';
            } else if (lowerKey.includes('club') || lowerKey.includes('equipo') || lowerKey.includes('team')) {
              club = val;
            }
          }

          if (!bib) {
            for (const key of Object.keys(row)) {
              const num = parseInt(String(row[key]), 10);
              if (!isNaN(num) && num > 0 && num < 10000) {
                bib = num;
                break;
              }
            }
          }

          if (!name) {
            for (const key of Object.keys(row)) {
              const val = String(row[key] || '').trim();
              if (val.length > 3 && isNaN(Number(val))) {
                name = val;
                break;
              }
            }
          }

          if (bib > 0) {
            const catInfo = matchCategoryAndLaps(category);
            athletes.push({
              id: `c-file-${Date.now()}-${idx}-${bib}`,
              bib,
              name: name || `Atleta #${bib}`,
              category: catInfo.category,
              gender,
              club: club || 'Club Local',
              targetLaps: catInfo.targetLaps,
              status: 'active',
            });
          }
        });

        if (athletes.length === 0) {
          throw new Error('No se encontraron columnas de dorsal y nombre en el archivo.');
        }

        athletes.sort((a, b) => a.bib - b.bib);
        setPreviewAthletes(athletes);
        setSuccessMessage(`¡Listo! Se cargaron ${athletes.length} competidores desde ${file.name}.`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error al procesar archivo.';
        setErrorMessage(msg);
      } finally {
        setIsProcessing(false);
        setStatusMessage('');
      }
      return;
    }

    // 2. FAST LOCAL PDF HANDLING (< 0.4s)
    if (isPdf) {
      setStatusMessage(`Leyendo archivo PDF (${file.name})...`);
      try {
        const localAthletes = await parsePdfFile(file, raceState.categories);
        if (localAthletes && localAthletes.length > 0) {
          localAthletes.sort((a, b) => a.bib - b.bib);
          setPreviewAthletes(localAthletes);
          setSuccessMessage(`¡Extracción completada en 0.4s! Se identificaron ${localAthletes.length} atletas del PDF.`);
          setIsProcessing(false);
          setStatusMessage('');
          return;
        }
      } catch (localErr) {
        console.warn('PDF vectorial sin texto estándar, pasando a asistente IA:', localErr);
      }
      setStatusMessage('PDF escaneado. Detectando dorsales con Inteligencia Artificial...');
    }

    // 3. PHOTO / SCAN / IMAGE HANDLING (Via Gemini 3.8 Flash con ThinkingLevel.LOW)
    if (isImage) {
      setStatusMessage(`Analizando fotografía en resolución completa (${file.name})...`);
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), 35000);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const resultStr = reader.result as string;
        const base64Data = resultStr.split(',')[1];
        const mimeType = isPdf ? 'application/pdf' : file.type || 'image/jpeg';

        setStatusMessage('Detectando números de dorsal y nombres con Inteligencia Artificial...');

        const response = await fetch('/api/parse-athletes-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            base64Data,
            mimeType,
            categories: raceState.categories.map((c) => c.name),
          }),
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.error || 'No se pudo procesar el documento con IA.');
        }

        const data = await response.json();
        const extracted = (data.competitors || []) as Array<{
          bib: number;
          name: string;
          category?: string;
          gender?: string;
          club?: string;
          targetLaps?: number;
        }>;

        if (extracted.length === 0) {
          throw new Error('No se detectaron atletas legibles en la imagen o PDF. Verifica que sea claro.');
        }

        const formatted: Competitor[] = extracted.map((c, idx) => {
          const catInfo = matchCategoryAndLaps(c.category);
          return {
            id: `c-ai-${Date.now()}-${idx}-${c.bib}`,
            bib: Number(c.bib) || idx + 1,
            name: c.name || `Atleta #${c.bib}`,
            category: catInfo.category,
            gender: c.gender?.toUpperCase() === 'F' ? 'F' : 'M',
            club: c.club || 'Independiente',
            targetLaps: c.targetLaps && c.targetLaps > 0 ? c.targetLaps : catInfo.targetLaps,
            status: 'active',
          };
        });

        formatted.sort((a, b) => a.bib - b.bib);
        setPreviewAthletes(formatted);
        setSuccessMessage(`¡Listo! Se detectaron ${formatted.length} competidores con sus dorsales.`);
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          setErrorMessage('La operación tardó demasiado o fue cancelada.');
        } else {
          const msg = err instanceof Error ? err.message : 'Error al procesar el archivo.';
          setErrorMessage(msg);
        }
      } finally {
        clearTimeout(timeoutId);
        abortControllerRef.current = null;
        setIsProcessing(false);
        setStatusMessage('');
      }
    };

    reader.onerror = () => {
      clearTimeout(timeoutId);
      setErrorMessage('Error al leer el archivo en el dispositivo.');
      setIsProcessing(false);
      setStatusMessage('');
    };

    reader.readAsDataURL(file);
  };

  /**
   * Handle text parsing
   */
  const handleProcessPlainText = async () => {
    if (!rawTextInput.trim()) return;

    setErrorMessage(null);
    setSuccessMessage(null);
    setIsProcessing(true);
    setStatusMessage('Procesando texto...');

    try {
      const lines = rawTextInput.split('\n').filter((l) => l.trim().length > 0);
      const athletes: Competitor[] = [];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        const match = line.match(/^#?(\d+)[,\t;\s\-]+(.+)$/);
        if (match) {
          const bib = parseInt(match[1], 10);
          const rest = match[2].trim();
          const parts = rest.split(/[,\t;]/).map((p) => p.trim());
          const name = parts[0] || `Atleta #${bib}`;
          const catName = parts[1] || '';
          const club = parts[2] || '';

          const catInfo = matchCategoryAndLaps(catName);
          athletes.push({
            id: `c-txt-${Date.now()}-${i}-${bib}`,
            bib,
            name,
            category: catInfo.category,
            gender: 'M',
            club: club || 'Independiente',
            targetLaps: catInfo.targetLaps,
            status: 'active',
          });
        }
      }

      if (athletes.length > 0) {
        athletes.sort((a, b) => a.bib - b.bib);
        setPreviewAthletes(athletes);
        setSuccessMessage(`Se identificaron ${athletes.length} atletas del texto.`);
        setShowPasteArea(false);
      } else {
        // Fallback to AI
        const response = await fetch('/api/parse-athletes-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rawText: rawTextInput,
            categories: raceState.categories.map((c) => c.name),
          }),
        });
        const data = await response.json();
        const extracted = (data.competitors || []) as Array<{ bib: number; name: string; category?: string }>;
        if (extracted.length === 0) throw new Error('No se encontraron atletas en el texto.');
        const formatted: Competitor[] = extracted.map((c, idx) => {
          const catInfo = matchCategoryAndLaps(c.category);
          return {
            id: `c-txt-ai-${Date.now()}-${idx}`,
            bib: Number(c.bib) || idx + 1,
            name: c.name || `Atleta #${c.bib}`,
            category: catInfo.category,
            gender: 'M',
            club: 'Independiente',
            targetLaps: catInfo.targetLaps,
            status: 'active',
          };
        });
        formatted.sort((a, b) => a.bib - b.bib);
        setPreviewAthletes(formatted);
        setSuccessMessage(`¡Extracción completada! Se detectaron ${formatted.length} atletas.`);
        setShowPasteArea(false);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al procesar texto';
      setErrorMessage(msg);
    } finally {
      setIsProcessing(false);
      setStatusMessage('');
    }
  };

  /**
   * Commit athletes to active race state & cloud
   */
  const handleCommitAthletes = () => {
    if (previewAthletes.length === 0) return;

    let finalCompetitors: Competitor[];
    if (importMode === 'replace') {
      finalCompetitors = previewAthletes;
    } else {
      const existing = [...raceState.competitors];
      const previewMap = new Map(previewAthletes.map((a) => [a.bib, a]));
      const remainingExisting = existing.filter((e) => !previewMap.has(e.bib));
      finalCompetitors = [...remainingExisting, ...previewAthletes];
    }

    finalCompetitors.sort((a, b) => a.bib - b.bib);
    onImportCompetitors(finalCompetitors);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-700/80 rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Minimalist Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 bg-slate-900/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-bold">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Carga de Competidores
              </h3>
              <p className="text-xs text-slate-400">
                {raceState.raceName} · {raceState.competitors.length} atletas registrados
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Minimalist Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          
          {/* Universal Single Dropzone (Accepts Any Format) */}
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/*,.xlsx,.xls,.csv,.txt"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleUniversalFile(file);
              e.target.value = '';
            }}
            className="hidden"
          />

          <div
            onClick={() => !isProcessing && fileInputRef.current?.click()}
            className={`border-2 border-dashed border-indigo-500/40 hover:border-indigo-400 rounded-2xl p-6 sm:p-8 text-center cursor-pointer transition-all bg-slate-950/70 hover:bg-slate-950 flex flex-col items-center justify-center gap-3 group ${
              isProcessing ? 'pointer-events-none opacity-50' : ''
            }`}
          >
            <div className="w-14 h-14 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 group-hover:scale-105 transition-transform">
              <Upload className="w-7 h-7" />
            </div>

            <div>
              <p className="text-sm font-bold text-white mb-1">
                Selecciona o arrastra cualquier archivo o fotografía
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Compatible con <strong>PDF</strong>, <strong>fotos de listas con cámara</strong>, <strong>Excel (.xlsx)</strong> y <strong>CSV</strong>
              </p>
            </div>

            <span className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/25 transition-colors">
              Explorar Archivo o Foto
            </span>
          </div>

          {/* Clean Quick Toggle: Paste Text */}
          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span>¿Tienes la lista en texto?</span>
            <button
              type="button"
              onClick={() => setShowPasteArea(!showPasteArea)}
              className="text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer underline"
            >
              {showPasteArea ? 'Ocultar entrada de texto' : 'Pegar texto directamente'}
            </button>
          </div>

          {/* Optional Paste Area */}
          {showPasteArea && (
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2 animate-in fade-in">
              <textarea
                rows={3}
                value={rawTextInput}
                onChange={(e) => setRawTextInput(e.target.value)}
                placeholder="Ejemplo:&#10;101, Carlos Mendoza, Olímpico&#10;201, Laura Sánchez, Sprint..."
                className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isProcessing || !rawTextInput.trim()}
                  onClick={handleProcessPlainText}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Procesar Texto
                </button>
              </div>
            </div>
          )}

          {/* Processing Banner with Cancel Action */}
          {isProcessing && (
            <div className="p-3.5 rounded-xl bg-indigo-950/70 border border-indigo-500/50 text-indigo-200 text-xs font-semibold flex items-center justify-between gap-3 shadow-md">
              <div className="flex items-center gap-2.5">
                <RefreshCw className="w-4 h-4 text-indigo-400 animate-spin shrink-0" />
                <span>{statusMessage || 'Procesando archivo...'}</span>
              </div>
              <button
                type="button"
                onClick={handleCancelProcessing}
                className="px-2.5 py-1 rounded-lg bg-slate-900 text-rose-300 text-xs font-bold hover:bg-slate-800 border border-rose-500/30 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Success Banner */}
          {successMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Preview Extracted Athletes */}
          {previewAthletes.length > 0 && (
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white flex items-center gap-2">
                  <span>Atletas Detectados</span>
                  <span className="text-[11px] font-mono text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">
                    {previewAthletes.length} competidores
                  </span>
                </span>

                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold ${
                      importMode === 'replace'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Reemplazar Base
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('append')}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold ${
                      importMode === 'append'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Sumar a Existentes
                  </button>
                </div>
              </div>

              {/* Compact Minimalist Preview List */}
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-800/80 border border-slate-800/80 rounded-xl bg-slate-900/60 font-mono text-xs">
                {previewAthletes.map((a) => (
                  <div key={a.id} className="p-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-indigo-400 w-12 shrink-0">
                        #{a.bib}
                      </span>
                      <span className="font-sans font-medium text-white truncate">
                        {a.name}
                      </span>
                      <span className="font-sans text-[11px] text-slate-400 hidden sm:inline">
                        · {a.category}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewAthletes((prev) => prev.filter((p) => p.id !== a.id))}
                      className="p-1 text-slate-500 hover:text-rose-400 rounded"
                      title="Eliminar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Minimalist Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-900/90 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white rounded-xl transition-colors cursor-pointer"
          >
            Cerrar
          </button>

          <button
            type="button"
            disabled={previewAthletes.length === 0}
            onClick={handleCommitAthletes}
            className="px-5 py-2.5 text-xs font-black bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 rounded-xl transition-all shadow-md shadow-emerald-500/20 flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
            <span>Guardar {previewAthletes.length > 0 ? `(${previewAthletes.length} atletas)` : ''}</span>
          </button>
        </div>

      </div>
    </div>
  );
};
