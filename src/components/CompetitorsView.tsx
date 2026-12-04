/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  UserPlus,
  FileSpreadsheet,
  Settings2,
  Trash2,
  Edit2,
  RotateCcw,
  Search,
  Check,
  AlertCircle,
  Upload,
  FileText,
  Sparkles,
  Loader2,
  Download,
  ArrowLeftRight,
} from 'lucide-react';
import {
  CategoryRule,
  Competitor,
  RaceState,
  RaceStatus,
} from '../types/triathlon.ts';
import {
  parseExcelFile,
  parsePdfFile,
  parseRosterLines,
} from '../utils/athleteFileParser.ts';

interface CompetitorsViewProps {
  raceState: RaceState;
  addCompetitor: (competitor: Competitor) => void;
  updateCompetitor: (competitor: Competitor) => void;
  deleteCompetitor: (id: string) => void;
  clearAllCompetitors: () => void;
  importCompetitors: (competitors: Competitor[]) => void;
  updateCategories: (categories: CategoryRule[]) => void;
  resetRecords: () => void;
}

export const CompetitorsView: React.FC<CompetitorsViewProps> = ({
  raceState,
  addCompetitor,
  updateCompetitor,
  deleteCompetitor,
  clearAllCompetitors,
  importCompetitors,
  updateCategories,
  resetRecords,
}) => {
  const [search, setSearch] = useState<string>('');
  const [selectedCatFilter, setSelectedCatFilter] = useState<string>('all');
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [showCategoryModal, setShowCategoryModal] = useState<boolean>(false);
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  const [editingComp, setEditingComp] = useState<Competitor | null>(null);

  // Deletion modals state (replaces blocked window.confirm)
  const [athleteToDelete, setAthleteToDelete] = useState<Competitor | null>(null);
  const [showClearAllModal, setShowClearAllModal] = useState<boolean>(false);
  const [showResetRecordsModal, setShowResetRecordsModal] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Form states for add/edit competitor
  const [bib, setBib] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [category, setCategory] = useState<string>(raceState.categories[0]?.name || 'Olímpico Estándar');
  const [gender, setGender] = useState<'M' | 'F'>('M');
  const [club, setClub] = useState<string>('');
  const [targetLaps, setTargetLaps] = useState<string>('4');
  const [status, setStatus] = useState<RaceStatus>('active');

  // Multi-format Import state (PDF, Excel, CSV, Text)
  const [importTab, setImportTab] = useState<'file' | 'paste'>('file');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStatus, setProcessingStatus] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);
  const [previewAthletes, setPreviewAthletes] = useState<Competitor[]>([]);
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [pastedText, setPastedText] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Category manager state
  const [editableCategories, setEditableCategories] = useState<CategoryRule[]>(raceState.categories);

  const handleOpenAdd = () => {
    setEditingComp(null);
    setBib('');
    setName('');
    const defaultCat = raceState.categories[0];
    setCategory(defaultCat?.name || 'Olímpico Estándar');
    setTargetLaps(String(defaultCat?.totalLaps || 4));
    setGender('M');
    setClub('');
    setStatus('active');
    setShowAddModal(true);
  };

  const handleOpenEdit = (comp: Competitor) => {
    setEditingComp(comp);
    setBib(String(comp.bib));
    setName(comp.name);
    setCategory(comp.category);
    setGender(comp.gender);
    setClub(comp.club || '');
    setTargetLaps(String(comp.targetLaps));
    setStatus(comp.status);
    setShowAddModal(true);
  };

  const handleCategorySelectChange = (newCatName: string) => {
    setCategory(newCatName);
    const matched = raceState.categories.find((c) => c.name === newCatName);
    if (matched) {
      setTargetLaps(String(matched.totalLaps));
    }
  };

  const handleSaveCompetitor = () => {
    const bibNum = parseInt(bib, 10);
    const lapsNum = parseInt(targetLaps, 10);
    if (isNaN(bibNum) || !name.trim() || isNaN(lapsNum)) return;

    if (editingComp) {
      updateCompetitor({
        ...editingComp,
        bib: bibNum,
        name: name.trim(),
        category,
        gender,
        club: club.trim(),
        targetLaps: lapsNum,
        status,
      });
    } else {
      const exists = raceState.competitors.some((c) => c.bib === bibNum);
      if (exists) {
        showToast(`El dorsal #${bibNum} ya está registrado.`);
        return;
      }

      addCompetitor({
        id: `c-${Date.now()}`,
        bib: bibNum,
        name: name.trim(),
        category,
        gender,
        club: club.trim(),
        targetLaps: lapsNum,
        status,
      });
    }

    setShowAddModal(false);
  };

  /**
   * Helper to normalize category name and assign corresponding target laps
   */
  const matchCategoryAndLaps = (catString?: string): { category: string; targetLaps: number } => {
    if (!catString) {
      const def = raceState.categories[0];
      return { category: def?.name || 'Olímpico Estándar', targetLaps: def?.totalLaps || 4 };
    }
    const clean = catString.toLowerCase();
    for (const cat of raceState.categories) {
      const catLower = cat.name.toLowerCase();
      if (clean.includes(catLower) || catLower.includes(clean)) {
        return { category: cat.name, targetLaps: cat.totalLaps };
      }
    }
    if (clean.includes('sprint') || clean.includes('corto')) {
      const spr = raceState.categories.find((c) => c.id === 'sprint');
      return { category: spr?.name || 'Sprint Individual', targetLaps: spr?.totalLaps || 2 };
    }
    if (clean.includes('70.3') || clean.includes('media') || clean.includes('iron') || clean.includes('medio')) {
      const med = raceState.categories.find((c) => c.id === 'media_distancia');
      return { category: med?.name || 'Media Distancia (70.3)', targetLaps: med?.totalLaps || 6 };
    }
    if (clean.includes('promo') || clean.includes('infant') || clean.includes('inicia')) {
      const pro = raceState.categories.find((c) => c.id === 'promocional');
      return { category: pro?.name || 'Promocional / Relevos', targetLaps: pro?.totalLaps || 1 };
    }
    return { category: raceState.categories[0]?.name || 'Olímpico Estándar', targetLaps: raceState.categories[0]?.totalLaps || 4 };
  };

  /**
   * Handle File Upload (.xlsx, .xls, .pdf, .csv, .tsv)
   */
  const handleFileUpload = async (file: File) => {
    setImportError(null);
    setPreviewAthletes([]);
    setIsProcessing(true);

    const fileName = file.name.toLowerCase();

    // 1. Check if Excel (.xlsx or .xls)
    if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
      setProcessingStatus(`Procesando hoja Excel localmente (${file.name})...`);
      try {
        const athletes = await parseExcelFile(file, raceState.categories);
        if (athletes.length === 0) {
          throw new Error('No se encontraron columnas de "Dorsal" y "Nombre" en el archivo Excel.');
        }
        setPreviewAthletes(athletes);
        setProcessingStatus(`¡Carga instantánea! Se detectaron ${athletes.length} competidores desde Excel.`);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Error al procesar archivo Excel';
        setImportError(message);
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    // 2. Check if PDF (.pdf) - Instant Local Extraction via PDF.js
    if (fileName.endsWith('.pdf')) {
      setProcessingStatus(`Extrayendo atletas del PDF en tu dispositivo (${file.name})...`);
      try {
        // Fast local PDF parsing without remote network delay
        const localAthletes = await parsePdfFile(file, raceState.categories);

        if (localAthletes.length > 0) {
          setPreviewAthletes(localAthletes);
          setProcessingStatus(`¡Extracción completada en 0.5s! Se detectaron ${localAthletes.length} atletas del PDF.`);
          setIsProcessing(false);
          return;
        }

        // If local parser didn't find formatted text (e.g. image-only scanned document), try quick server assist
        setProcessingStatus('PDF con formato no estándar. Procesando con asistente inteligente...');
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const resultStr = reader.result as string;
            const base64Data = resultStr.split(',')[1];

            // 35s timeout to avoid indefinite hanging
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 35000);

            const response = await fetch('/api/parse-athletes-ai', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                base64Data,
                mimeType: 'application/pdf',
                categories: raceState.categories.map((c) => c.name),
              }),
            });
            clearTimeout(timeoutId);

            if (!response.ok) {
              const errData = await response.json().catch(() => ({}));
              throw new Error(errData.error || 'No se pudo extraer la lista de competidores.');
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
              throw new Error('No se detectaron tablas de atletas en el documento.');
            }

            const formatted: Competitor[] = extracted.map((c, idx) => {
              const catInfo = matchCategoryAndLaps(c.category);
              return {
                id: `c-imp-pdf-${Date.now()}-${idx}-${c.bib}`,
                bib: Number(c.bib) || idx + 1,
                name: c.name,
                category: catInfo.category,
                gender: c.gender?.toUpperCase() === 'F' ? 'F' : 'M',
                club: c.club || 'Independiente',
                targetLaps: c.targetLaps && c.targetLaps > 0 ? c.targetLaps : catInfo.targetLaps,
                status: 'active',
              };
            });

            setPreviewAthletes(formatted);
            setProcessingStatus(`¡Procesado exitoso! Se extrajeron ${formatted.length} competidores.`);
          } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : 'Error al procesar PDF';
            setImportError(
              msg.includes('aborted')
                ? 'El archivo tardó demasiado. Prueba exportándolo a Excel (.xlsx) o copiando y pegando el texto en la pestaña contigua.'
                : msg
            );
          } finally {
            setIsProcessing(false);
          }
        };
        reader.readAsDataURL(file);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Error al procesar el archivo PDF';
        setImportError(message);
        setIsProcessing(false);
      }
      return;
    }

    // 3. Check if CSV or Text
    if (fileName.endsWith('.csv') || fileName.endsWith('.tsv') || fileName.endsWith('.txt')) {
      setProcessingStatus(`Leyendo archivo de texto plano (${file.name})...`);
      try {
        const text = await file.text();
        handleParsePlainText(text);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Error al leer archivo';
        setImportError(message);
        setIsProcessing(false);
      }
      return;
    }

    // 4. Check if Image (Photo / Scan)
    if (file.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp)$/i.test(fileName)) {
      setProcessingStatus(`Procesando foto/imagen (${file.name}) con Inteligencia Artificial...`);
      const reader = new FileReader();
      reader.onload = async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 35000);
        try {
          const resultStr = reader.result as string;
          const base64Data = resultStr.split(',')[1];
          const response = await fetch('/api/parse-athletes-ai', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              base64Data,
              mimeType: file.type || 'image/jpeg',
              categories: raceState.categories.map((c) => c.name),
            }),
          });
          clearTimeout(timeoutId);
          if (!response.ok) {
            const errJson = await response.json().catch(() => ({}));
            throw new Error(errJson.error || 'No se pudo procesar la imagen.');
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
            throw new Error('No se detectaron atletas legibles en la imagen.');
          }
          const formatted: Competitor[] = extracted.map((c, idx) => {
            const catInfo = matchCategoryAndLaps(c.category);
            return {
              id: `c-imp-img-${Date.now()}-${idx}-${c.bib}`,
              bib: Number(c.bib) || idx + 1,
              name: c.name,
              category: catInfo.category,
              gender: c.gender?.toUpperCase() === 'F' ? 'F' : 'M',
              club: c.club || 'Independiente',
              targetLaps: c.targetLaps && c.targetLaps > 0 ? c.targetLaps : catInfo.targetLaps,
              status: 'active',
            };
          });
          setPreviewAthletes(formatted);
          setProcessingStatus(`¡Foto procesada con éxito! Se detectaron ${formatted.length} competidores.`);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Error al procesar la imagen.';
          setImportError(msg);
        } finally {
          setIsProcessing(false);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    setImportError('Formato no compatible. Por favor sube un archivo Excel (.xlsx, .xls), PDF (.pdf), imagen (.jpg, .png) o CSV (.csv).');
    setIsProcessing(false);
  };
  const handleSwapNameCategory = () => {
    setPreviewAthletes((prev) =>
      prev.map((a) => ({
        ...a,
        name: a.category,
        category: a.name,
      }))
    );
  };

  const handleSwapNameClub = () => {
    setPreviewAthletes((prev) =>
      prev.map((a) => ({
        ...a,
        name: a.club || a.name,
        club: a.name,
      }))
    );
  };

  /**
   * Parse plain text / pasted table
   */
  const handleParsePlainText = async (text: string) => {
    setIsProcessing(true);
    setImportError(null);
    setProcessingStatus('Analizando formato de texto...');

    // Use triathlon line parser
    const localAthletes = parseRosterLines(text.split('\n'), raceState.categories);
    if (localAthletes.length > 0) {
      setPreviewAthletes(localAthletes);
      setProcessingStatus(`¡Se extrajeron ${localAthletes.length} atletas del texto!`);
      setIsProcessing(false);
      return;
    }

    // Otherwise, call Gemini AI to intelligently extract unstructured pasted text
    setProcessingStatus('Texto no delimitado. Procesando con Inteligencia Artificial...');
    try {
      const response = await fetch('/api/parse-athletes-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: text,
          categories: raceState.categories.map((c) => c.name),
        }),
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || 'Error al procesar el texto con IA');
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
        throw new Error('No se pudieron identificar competidores en el texto proporcionado.');
      }

      const formatted: Competitor[] = extracted.map((c, idx) => {
        const catInfo = matchCategoryAndLaps(c.category);
        return {
          id: `c-ai-txt-${Date.now()}-${idx}`,
          bib: Number(c.bib) || idx + 1,
          name: c.name,
          category: catInfo.category,
          gender: c.gender?.toUpperCase() === 'F' ? 'F' : 'M',
          club: c.club || 'Independiente',
          targetLaps: c.targetLaps && c.targetLaps > 0 ? c.targetLaps : catInfo.targetLaps,
          status: 'active',
        };
      });

      setPreviewAthletes(formatted);
      setProcessingStatus(`¡La IA detectó ${formatted.length} competidores correctamente!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      setImportError(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  /**
   * Commit preview athletes to race state
   */
  const handleConfirmImport = () => {
    if (previewAthletes.length === 0) return;

    if (importMode === 'replace') {
      importCompetitors(previewAthletes);
    } else {
      // Append without duplicate bibs
      const existingBibs = new Set(raceState.competitors.map((c) => c.bib));
      const newOnly = previewAthletes.filter((c) => !existingBibs.has(c.bib));
      importCompetitors([...raceState.competitors, ...newOnly]);
    }

    setShowImportModal(false);
    setPreviewAthletes([]);
    showToast(`¡Se han inscrito ${previewAthletes.length} atletas oficiales en la carrera!`);
  };

  // Save Category Rule modifications
  const handleSaveCategories = () => {
    updateCategories(editableCategories);
    const updatedCompetitors = raceState.competitors.map((comp) => {
      const cat = editableCategories.find((c) => c.name === comp.category);
      if (cat && cat.totalLaps !== comp.targetLaps) {
        return { ...comp, targetLaps: cat.totalLaps };
      }
      return comp;
    });
    importCompetitors(updatedCompetitors);
    setShowCategoryModal(false);
  };

  // Filtered list
  const filteredCompetitors = raceState.competitors.filter((c) => {
    if (selectedCatFilter !== 'all' && c.category !== selectedCatFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        String(c.bib).includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.club || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto px-4 py-4 md:py-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Base de Datos de Competidores
            </h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-mono-numbers">
              {raceState.competitors.length} inscritos
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Gestión de atletas, categorías de distancia y reglas de vueltas reglamentarias en ciclismo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setEditableCategories(raceState.categories);
              setShowCategoryModal(true);
            }}
            className="px-3 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl transition-colors flex items-center gap-1.5"
            title="Ajustar vueltas y distancias por categoría"
          >
            <Settings2 className="w-4 h-4 text-slate-400" />
            <span>Reglas de Vueltas</span>
          </button>

          <button
            onClick={() => {
              setPreviewAthletes([]);
              setImportError(null);
              setProcessingStatus('');
              setShowImportModal(true);
            }}
            className="px-3.5 py-2 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>Importar PDF / Excel</span>
          </button>

          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl transition-colors flex items-center gap-1.5 shadow-md shadow-emerald-500/20"
          >
            <UserPlus className="w-4 h-4" />
            <span>Nuevo Atleta</span>
          </button>

          {raceState.competitors.length > 0 && (
            <button
              onClick={() => setShowClearAllModal(true)}
              className="px-3.5 py-2 text-xs font-bold bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/60 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm"
              title="Borrar todos los atletas cargados por defecto para empezar de cero"
            >
              <Trash2 className="w-4 h-4 text-rose-400" />
              <span>Borrar Atletas por Defecto</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and search */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-5 flex flex-col sm:flex-row gap-3 items-center justify-between shadow-lg">
        <div className="relative flex-1 w-full max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por dorsal, nombre o club..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          <button
            onClick={() => setSelectedCatFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              selectedCatFilter === 'all'
                ? 'bg-emerald-500 text-slate-950 font-bold'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Todas ({raceState.competitors.length})
          </button>
          {raceState.categories.map((cat) => {
            const count = raceState.competitors.filter((c) => c.category === cat.name).length;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCatFilter(cat.name)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedCatFilter === cat.name
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {cat.name} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Competitors List Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-950/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider text-[11px] font-semibold">
                <th className="p-3">Dorsal</th>
                <th className="p-3">Nombre Completo</th>
                <th className="p-3">Categoría</th>
                <th className="p-3 text-center">Vueltas Req.</th>
                <th className="p-3">Club / Equipo</th>
                <th className="p-3 text-center">Estado</th>
                <th className="p-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {filteredCompetitors.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    No hay competidores registrados con este criterio.
                  </td>
                </tr>
              ) : (
                filteredCompetitors.map((comp) => (
                  <tr key={comp.id} className="hover:bg-slate-800/50 transition-colors">
                    <td className="p-3 font-mono-numbers font-bold text-white text-sm">
                      <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
                        #{comp.bib}
                      </span>
                    </td>
                    <td className="p-3 font-bold text-slate-100">
                      <div>{comp.name}</div>
                      <span className="text-[10px] text-slate-500 font-normal">
                        {comp.gender === 'M' ? 'Varonil' : 'Femenil'}
                      </span>
                    </td>
                    <td className="p-3 text-slate-300">{comp.category}</td>
                    <td className="p-3 text-center font-mono-numbers font-bold text-emerald-400">
                      {comp.targetLaps} vueltas
                    </td>
                    <td className="p-3 text-slate-400">{comp.club || 'Independiente'}</td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        comp.status === 'active'
                          ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                          : comp.status === 'finished'
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                      }`}>
                        {comp.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEdit(comp)}
                          className="p-1.5 text-slate-400 hover:text-white rounded transition-colors"
                          title="Editar"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setAthleteToDelete(comp)}
                          className="p-1.5 text-slate-400 hover:text-rose-400 rounded transition-colors"
                          title="Eliminar atleta"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Danger Zone: Reset passes & Clear default athletes */}
      <div className="mt-8 p-4 rounded-2xl bg-rose-950/20 border border-rose-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold text-rose-300 uppercase tracking-wider">
            Zona de Control y Limpieza de Prueba
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Borra los competidores cargados por defecto o reinicia las marcas de tiempo para dar inicio a la competencia oficial.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowClearAllModal(true)}
            className="px-3.5 py-1.5 text-xs font-semibold bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 rounded-xl transition-colors flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Vaciar Todos los Atletas</span>
          </button>
          <button
            onClick={() => setShowResetRecordsModal(true)}
            className="px-3.5 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl transition-colors flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reiniciar Pasos</span>
          </button>
        </div>
      </div>

      {/* =========================================================================
          MODAL: MULTI-FORMAT ATHLETE IMPORTER (PDF, EXCEL, CSV, TEXT)
         ========================================================================= */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-2xl w-full p-5 sm:p-7 shadow-2xl my-6">
            
            {/* Header */}
            <div className="flex items-start justify-between mb-4 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white tracking-tight flex items-center gap-2">
                    Importar Lista Oficial de Atletas
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      PDF · EXCEL · CSV
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Sube la lista de salida en archivo Excel (.xlsx / .xls), documento PDF o pega el texto directamente.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowImportModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            {/* Mode Tabs */}
            <div className="flex items-center gap-2 mb-4 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
              <button
                onClick={() => setImportTab('file')}
                className={`flex-1 py-1.5 rounded-lg font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                  importTab === 'file'
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Subir Archivo (Excel o PDF)</span>
              </button>
              <button
                onClick={() => setImportTab('paste')}
                className={`flex-1 py-1.5 rounded-lg font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                  importTab === 'paste'
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Pegar Texto o Tabla</span>
              </button>
            </div>

            {/* Tab 1: File Upload (Drag & Drop) */}
            {importTab === 'file' && (
              <div className="mb-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.pdf,.csv,.tsv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileUpload(file);
                  }}
                />

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleFileUpload(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-700 hover:border-emerald-500 rounded-2xl p-6 sm:p-8 text-center cursor-pointer transition-all bg-slate-950/60 hover:bg-slate-950 group"
                >
                  <div className="w-12 h-12 rounded-2xl bg-slate-800 group-hover:bg-emerald-500/20 text-slate-400 group-hover:text-emerald-400 mx-auto flex items-center justify-center mb-3 transition-colors">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div className="text-sm font-bold text-white mb-1">
                    Arrastra tu archivo aquí o haz clic para seleccionarlo
                  </div>
                  <div className="text-xs text-slate-400 max-w-sm mx-auto">
                    Formatos admitidos: <strong>Excel (.xlsx, .xls)</strong>, <strong>Documento PDF (.pdf)</strong> o <strong>CSV (.csv)</strong>.
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Paste Raw Text */}
            {importTab === 'paste' && (
              <div className="mb-4">
                <textarea
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  rows={6}
                  placeholder={`Pega el texto copiado de un PDF o tabla de Excel, por ejemplo:\n101  Carlos Mendoza  Olímpico Estándar  M  Tri Pacífico\n102  Valeria Sotomayor  Olímpico Estándar  F  Club Náutico\n201  Bruno Valenzuela  Sprint Individual  M  Costa Brava`}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white font-mono placeholder-slate-600 focus:outline-none focus:border-emerald-500 mb-2"
                />

                <button
                  onClick={() => handleParsePlainText(pastedText)}
                  disabled={!pastedText.trim() || isProcessing}
                  className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-emerald-400 font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 border border-slate-700 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Analizar y Extraer Atletas</span>
                </button>
              </div>
            )}

            {/* Processing State Indicator */}
            {isProcessing && (
              <div className="bg-emerald-950/30 border border-emerald-500/40 rounded-xl p-3 mb-4 flex items-center gap-3 text-emerald-300 text-xs animate-pulse">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-400 shrink-0" />
                <span>{processingStatus}</span>
              </div>
            )}

            {/* Error Message */}
            {importError && (
              <div className="bg-rose-950/30 border border-rose-500/40 rounded-xl p-3 mb-4 flex items-start gap-2.5 text-rose-300 text-xs">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Error en la importación:</span> {importError}
                </div>
              </div>
            )}

            {/* Preview Staged Athletes Table */}
            {previewAthletes.length > 0 && (
              <div className="mt-4 border-t border-slate-800 pt-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      Vista Previa de Atletas Detectados
                    </span>
                    <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-mono-numbers">
                      {previewAthletes.length} atletas
                    </span>
                  </div>

                  {/* Mode: Replace or Append */}
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-400">Modo:</span>
                    <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
                      <input
                        type="radio"
                        checked={importMode === 'replace'}
                        onChange={() => setImportMode('replace')}
                        className="text-emerald-500"
                      />
                      <span>Reemplazar lista</span>
                    </label>
                    <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
                      <input
                        type="radio"
                        checked={importMode === 'append'}
                        onChange={() => setImportMode('append')}
                        className="text-emerald-500"
                      />
                      <span>Añadir nuevos</span>
                    </label>
                  </div>
                </div>

                {/* Column Inversion Correction Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-3 py-2 bg-slate-950/80 rounded-xl border border-slate-800 text-[11px] text-slate-300">
                  <span className="text-slate-400 font-semibold text-[10px] uppercase">
                    Ajuste rápido de columnas:
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleSwapNameCategory}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors flex items-center gap-1"
                      title="Intercambiar columna Atleta y Categoría"
                    >
                      <ArrowLeftRight className="w-3 h-3 text-emerald-400" />
                      <span>Cambiar Atleta ↔ Categoría</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSwapNameClub}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors flex items-center gap-1"
                      title="Intercambiar columna Atleta y Club"
                    >
                      <ArrowLeftRight className="w-3 h-3 text-emerald-400" />
                      <span>Cambiar Atleta ↔ Club/Nombre</span>
                    </button>
                  </div>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl max-h-52 overflow-y-auto mb-4">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900 text-slate-400 text-[10px] uppercase sticky top-0">
                      <tr>
                        <th className="p-2">Dorsal</th>
                        <th className="p-2">Atleta</th>
                        <th className="p-2">Categoría</th>
                        <th className="p-2">Género</th>
                        <th className="p-2">Club</th>
                        <th className="p-2 text-center">Vueltas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-slate-300">
                      {previewAthletes.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-900/50">
                          <td className="p-2 font-mono-numbers font-bold text-emerald-400">
                            #{a.bib}
                          </td>
                          <td className="p-2 font-medium text-white">{a.name}</td>
                          <td className="p-2 text-[11px] text-slate-300">{a.category}</td>
                          <td className="p-2 text-[11px] text-slate-400">{a.gender}</td>
                          <td className="p-2 text-[11px] text-slate-400">{a.club || '—'}</td>
                          <td className="p-2 text-center font-mono-numbers font-bold text-emerald-400">
                            {a.targetLaps}V
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Confirm import action */}
                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={() => setPreviewAthletes([])}
                    className="px-3 py-2 text-xs text-slate-400 hover:text-white"
                  >
                    Descartar Vista Previa
                  </button>
                  <button
                    onClick={handleConfirmImport}
                    className="px-5 py-2 text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl transition-colors shadow-lg shadow-emerald-500/20 flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Inscribir {previewAthletes.length} Atletas Oficiales</span>
                  </button>
                </div>
              </div>
            )}

            {/* Footer tips */}
            <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
              <span>El sistema detecta automáticamente columnas de Dorsal, Nombre, Categoría y Club.</span>
              <button
                onClick={() => {
                  const sampleCsv = `dorsal,nombre,categoria,genero,club,vueltas\n101,Carlos Mendoza,Olímpico Estándar,M,Tri Pacífico,4\n102,Valeria Sotomayor,Olímpico Estándar,F,Club Náutico,4\n201,Bruno Valenzuela,Sprint Individual,M,Veloz Endurance,2\n301,Rodrigo Zúñiga,Media Distancia (70.3),M,Iron Team,6`;
                  handleParsePlainText(sampleCsv);
                }}
                className="text-emerald-400 hover:underline"
              >
                Probar con datos de muestra
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Modal Add/Edit Single Competitor */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-3">
              {editingComp ? 'Editar Competidor' : 'Inscribir Nuevo Competidor'}
            </h3>

            <div className="space-y-3 mb-5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Número de Dorsal (#)
                  </label>
                  <input
                    type="number"
                    value={bib}
                    onChange={(e) => setBib(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs font-mono-numbers focus:border-emerald-500"
                    placeholder="101"
                    disabled={!!editingComp}
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Género
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'M' | 'F')}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:border-emerald-500"
                  >
                    <option value="M">Varonil (M)</option>
                    <option value="F">Femenil (F)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Nombre Completo
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:border-emerald-500"
                  placeholder="Ej. Mateo Silva"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Categoría / Prueba
                  </label>
                  <select
                    value={category}
                    onChange={(e) => handleCategorySelectChange(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:border-emerald-500"
                  >
                    {raceState.categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Vueltas Requeridas
                  </label>
                  <input
                    type="number"
                    value={targetLaps}
                    onChange={(e) => setTargetLaps(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs font-mono-numbers focus:border-emerald-500"
                    placeholder="4"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Club o Equipo
                </label>
                <input
                  type="text"
                  value={club}
                  onChange={(e) => setClub(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:border-emerald-500"
                  placeholder="Ej. Triatlón Pacífico"
                />
              </div>

              {editingComp && (
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    Estado en Carrera
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as RaceStatus)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:border-emerald-500"
                  >
                    <option value="active">Activo (En Ruta)</option>
                    <option value="finished">Finalizado</option>
                    <option value="dnf">DNF (Abandono)</option>
                    <option value="dsq">DSQ (Descalificado)</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setShowAddModal(false)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveCompetitor}
                className="px-4 py-2 text-xs font-bold bg-emerald-500 text-slate-950 rounded-lg hover:bg-emerald-400 transition-colors"
              >
                Guardar Atleta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Categories & Laps Rules Manager */}
      {showCategoryModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-2">
              Configuración de Vueltas por Categoría
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Ajusta la cantidad de vueltas reglamentarias que cada categoría debe dar en el circuito de ciclismo.
            </p>

            <div className="space-y-3 mb-5 max-h-[60vh] overflow-y-auto">
              {editableCategories.map((cat, idx) => (
                <div
                  key={cat.id}
                  className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="flex-1">
                    <div className="font-bold text-sm text-white">{cat.name}</div>
                    <div className="text-[11px] text-slate-400">{cat.description}</div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div>
                      <label className="text-[10px] text-slate-500 uppercase block font-semibold">
                        Distancia (km)
                      </label>
                      <input
                        type="number"
                        value={cat.distanceKm}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          const next = [...editableCategories];
                          next[idx] = { ...next[idx], distanceKm: val };
                          setEditableCategories(next);
                        }}
                        className="w-16 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white font-mono-numbers text-center"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-slate-500 uppercase block font-semibold">
                        Vueltas
                      </label>
                      <input
                        type="number"
                        value={cat.totalLaps}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10) || 1;
                          const next = [...editableCategories];
                          next[idx] = { ...next[idx], totalLaps: val };
                          setEditableCategories(next);
                        }}
                        className="w-16 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-emerald-400 font-bold font-mono-numbers text-center"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setShowCategoryModal(false)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveCategories}
                className="px-4 py-2 text-xs font-bold bg-emerald-500 text-slate-950 rounded-lg hover:bg-emerald-400 transition-colors"
              >
                Guardar Reglas de Vueltas
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Delete Single Competitor Confirmation */}
      {athleteToDelete && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-100">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-sm w-full p-6 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center mb-3">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-white mb-1">
              ¿Eliminar atleta #{athleteToDelete.bib}?
            </h3>
            <p className="text-xs text-slate-300 mb-4 leading-relaxed">
              Vas a eliminar a <strong>{athleteToDelete.name}</strong> ({athleteToDelete.category}) de la lista oficial de competidores.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setAthleteToDelete(null)}
                className="px-3.5 py-2 text-xs text-slate-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  deleteCompetitor(athleteToDelete.id);
                  setAthleteToDelete(null);
                  showToast(`Atleta #${athleteToDelete.bib} eliminado.`);
                }}
                className="px-4 py-2 text-xs font-bold bg-rose-500 hover:bg-rose-400 text-white rounded-xl transition-colors shadow-md shadow-rose-500/20"
              >
                Eliminar Atleta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Clear All Default Competitors Confirmation */}
      {showClearAllModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-100">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center mb-4">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">
              ¿Borrar todos los atletas por defecto?
            </h3>
            <p className="text-xs text-slate-300 mb-5 leading-relaxed">
              Se eliminarán los <strong>{raceState.competitors.length} atletas</strong> cargados de muestra. Esto dejará la base de datos limpia para que puedas inscribir o importar únicamente a los atletas oficiales de tu evento de triatlón.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
              <button
                onClick={() => setShowClearAllModal(false)}
                className="px-4 py-2 text-xs text-slate-400 hover:text-white font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  clearAllCompetitors();
                  setShowClearAllModal(false);
                  showToast('¡Se vaciaron todos los atletas de la base de datos!');
                }}
                className="px-5 py-2 text-xs font-bold bg-rose-500 hover:bg-rose-400 text-white rounded-xl transition-colors shadow-lg shadow-rose-500/20"
              >
                Sí, Vaciar Base de Datos
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Reset Race Records Confirmation */}
      {showResetRecordsModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-100">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mb-4">
              <RotateCcw className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">
              ¿Reiniciar pasos y cronometraje de carrera?
            </h3>
            <p className="text-xs text-slate-300 mb-5 leading-relaxed">
              Esta acción borrará todas las marcas de paso capturadas por los jueces en los checkpoints, poniendo en cero las vueltas de todos los ciclistas para dar inicio oficial a la prueba.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
              <button
                onClick={() => setShowResetRecordsModal(false)}
                className="px-4 py-2 text-xs text-slate-400 hover:text-white font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  resetRecords();
                  setShowResetRecordsModal(false);
                  showToast('Pasos de carrera reiniciados a cero.');
                }}
                className="px-5 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl transition-colors shadow-lg"
              >
                Sí, Reiniciar Pasos
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating In-App Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 border border-emerald-500/40 text-emerald-300 px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2 text-xs font-semibold animate-in slide-in-from-bottom-3 duration-200">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
