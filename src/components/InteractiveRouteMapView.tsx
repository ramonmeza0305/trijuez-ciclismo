/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import QRCode from 'qrcode';
import {
  MapPin,
  Upload,
  Share2,
  Search,
  Flag,
  Crosshair,
  QrCode,
  Check,
  Copy,
  Radio,
  Eye,
  Settings,
  X,
  Play,
  RotateCcw,
  ArrowRight,
  ChevronRight,
  Info,
  Maximize2,
  Trash2,
} from 'lucide-react';
import { Competitor, Checkpoint, PassRecord, RaceState, RouteMapConfig, RouteMapPin } from '../types/triathlon.ts';
import {
  computeCompetitorProgress,
  getCheckpointCode,
  getCheckpointColor,
} from '../utils/arbitration.ts';
import { soundEffects } from '../utils/audioFeedback.ts';
import { CheckpointBadge } from './CheckpointBadge.tsx';

interface InteractiveRouteMapViewProps {
  raceState: RaceState;
  recordPass: (bib: number, checkpointIdOverride?: string) => void;
  activeCheckpointId: string;
  setActiveCheckpointId: (id: string) => void;
  updateRouteMap: (config: RouteMapConfig) => void;
  isPublicView?: boolean;
  onTogglePublicView?: () => void;
}

export const InteractiveRouteMapView: React.FC<InteractiveRouteMapViewProps> = ({
  raceState,
  recordPass,
  activeCheckpointId,
  setActiveCheckpointId,
  updateRouteMap,
  isPublicView = false,
  onTogglePublicView,
}) => {
  // Navigation / View modes
  const [mode, setMode] = useState<'spectator' | 'calibrate'>('spectator');
  const [selectedBib, setSelectedBib] = useState<number | null>(() => {
    return raceState.competitors[0]?.bib || null;
  });
  const [athleteSearch, setAthleteSearch] = useState<string>('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');

  // Sorted checkpoints in route order
  const sortedCheckpoints = useMemo(() => {
    return [...raceState.checkpoints].sort((a, b) => a.order - b.order);
  }, [raceState.checkpoints]);

  // Calibrating / Pin placement state
  const [activeCalibrateCpId, setActiveCalibrateCpId] = useState<string>(() => {
    return raceState.checkpoints[0]?.id || '';
  });
  const [draggingCpId, setDraggingCpId] = useState<string | null>(null);
  const [dragPinCoords, setDragPinCoords] = useState<{ cpId: string; x: number; y: number } | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState<boolean>(false);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const dragPinRef = useRef<{ cpId: string; x: number; y: number } | null>(null);
  const routeMapConfigRef = useRef<RouteMapConfig>(raceState.routeMap || { defaultBg: 'schematic', pins: {} });
  const updateRouteMapRef = useRef(updateRouteMap);

  // QR & Share Modal state
  const [showQrModal, setShowQrModal] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // Isolated Judge Quick-Capture Modal
  const [showCaptureModal, setShowCaptureModal] = useState<boolean>(false);
  const [captureBibInput, setCaptureBibInput] = useState<string>('');
  const [captureSelectedCpId, setCaptureSelectedCpId] = useState<string>(activeCheckpointId);
  const [captureFeedback, setCaptureFeedback] = useState<string | null>(null);

  // Auto-select first checkpoint if none selected when entering calibration mode
  useEffect(() => {
    if (mode === 'calibrate') {
      if (!activeCalibrateCpId || !sortedCheckpoints.some((c) => c.id === activeCalibrateCpId)) {
        if (sortedCheckpoints[0]) {
          setActiveCalibrateCpId(sortedCheckpoints[0].id);
        }
      }
    }
  }, [mode, activeCalibrateCpId, sortedCheckpoints]);

  // Current route map configuration
  const routeMapConfig = useMemo<RouteMapConfig>(() => {
    if (raceState.routeMap && Object.keys(raceState.routeMap.pins || {}).length > 0) {
      return raceState.routeMap;
    }
    // Default fallback pins in a neat circuit loop
    const fallbackPins: Record<string, RouteMapPin> = {};
    sortedCheckpoints.forEach((cp, idx) => {
      const angle = (idx / (sortedCheckpoints.length || 1)) * 2 * Math.PI;
      const x = Math.round(50 + 36 * Math.cos(angle));
      const y = Math.round(50 + 32 * Math.sin(angle));
      fallbackPins[cp.id] = { x, y };
    });
    return {
      defaultBg: 'schematic',
      pins: fallbackPins,
    };
  }, [raceState.routeMap, sortedCheckpoints]);

  useEffect(() => {
    routeMapConfigRef.current = routeMapConfig;
  }, [routeMapConfig]);

  useEffect(() => {
    updateRouteMapRef.current = updateRouteMap;
  }, [updateRouteMap]);

  // Selected competitor object
  const selectedCompetitor = useMemo(() => {
    if (selectedBib === null) return null;
    return raceState.competitors.find((c) => c.bib === selectedBib) || null;
  }, [selectedBib, raceState.competitors]);

  // Progress computation for selected competitor
  const competitorProgress = useMemo(() => {
    if (!selectedCompetitor) return null;
    return computeCompetitorProgress(selectedCompetitor, raceState.records, sortedCheckpoints);
  }, [selectedCompetitor, raceState.records, sortedCheckpoints]);

  // Public Share URL
  const publicShareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'public');
    return url.toString();
  }, []);

  // Generate QR Code on modal open
  useEffect(() => {
    if (showQrModal && publicShareUrl) {
      QRCode.toDataURL(publicShareUrl, {
        width: 320,
        margin: 1.5,
        color: {
          dark: '#022c22', // deep emerald/slate
          light: '#ffffff',
        },
      })
        .then((url) => setQrDataUrl(url))
        .catch((err) => console.error('Error generating QR:', err));
    }
  }, [showQrModal, publicShareUrl]);

  // Filtered athletes list for spectator search
  const filteredAthletes = useMemo(() => {
    return raceState.competitors.filter((c) => {
      if (selectedCategoryFilter !== 'all' && c.category !== selectedCategoryFilter) {
        return false;
      }
      if (!athleteSearch.trim()) return true;
      const q = athleteSearch.toLowerCase().trim();
      return (
        String(c.bib).includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.club || '').toLowerCase().includes(q)
      );
    });
  }, [raceState.competitors, selectedCategoryFilter, athleteSearch]);

  // Handle image upload for the route map
  const handleMapImageUpload = (file: File) => {
    if (!file.type.startsWith('image/')) {
      alert('Por favor selecciona un archivo de imagen (PNG, JPG, WebP).');
      return;
    }
    setIsUploadingImage(true);
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      if (result) {
        updateRouteMap({
          ...routeMapConfig,
          imageUrl: result,
          defaultBg: undefined,
        });
      }
      setIsUploadingImage(false);
    };
    reader.readAsDataURL(file);
  };

  // Reset to schematic circuit map
  const handleResetToSchematic = () => {
    updateRouteMap({
      ...routeMapConfig,
      imageUrl: undefined,
      defaultBg: 'schematic',
    });
  };

  // Dragging CP Pin: Global window pointer & touch listeners (Zero-lag 60fps)
  useEffect(() => {
    if (!draggingCpId) return;

    let animId: number | null = null;

    const updateCoords = (clientX: number, clientY: number) => {
      if (!mapContainerRef.current || !draggingCpId) return;
      const rect = mapContainerRef.current.getBoundingClientRect();
      const x = Math.max(3, Math.min(97, Math.round(((clientX - rect.left) / rect.width) * 100)));
      const y = Math.max(4, Math.min(96, Math.round(((clientY - rect.top) / rect.height) * 100)));

      dragPinRef.current = { cpId: draggingCpId, x, y };

      if (animId !== null) cancelAnimationFrame(animId);
      animId = requestAnimationFrame(() => {
        setDragPinCoords({ cpId: draggingCpId, x, y });
      });
    };

    const onPointerMove = (e: PointerEvent) => {
      updateCoords(e.clientX, e.clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) {
        if (e.cancelable) e.preventDefault();
        updateCoords(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const onPointerEnd = () => {
      if (animId !== null) cancelAnimationFrame(animId);
      const finalCoords = dragPinRef.current;
      if (finalCoords) {
        const currentConfig = routeMapConfigRef.current;
        updateRouteMapRef.current({
          ...currentConfig,
          pins: {
            ...currentConfig.pins,
            [finalCoords.cpId]: { x: finalCoords.x, y: finalCoords.y },
          },
        });
        soundEffects.playSuccessBeep();
      }
      dragPinRef.current = null;
      setDragPinCoords(null);
      setDraggingCpId(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onPointerEnd);
    window.addEventListener('touchcancel', onPointerEnd);

    return () => {
      if (animId !== null) cancelAnimationFrame(animId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onPointerEnd);
      window.removeEventListener('touchcancel', onPointerEnd);
    };
  }, [draggingCpId]);

  // Pointer down on a pin
  const handlePinPointerDown = (cpId: string, e: React.PointerEvent) => {
    if (mode !== 'calibrate') return;
    e.stopPropagation();
    const currentPin = routeMapConfigRef.current.pins[cpId] || { x: 50, y: 50 };
    dragPinRef.current = { cpId, x: currentPin.x, y: currentPin.y };
    setDragPinCoords({ cpId, x: currentPin.x, y: currentPin.y });
    setDraggingCpId(cpId);
    setActiveCalibrateCpId(cpId);
    soundEffects.playKeyTap();
  };

  // Tap anywhere on map to instantly place active pin digitally & start drag
  const handleMapPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== 'calibrate' || !mapContainerRef.current) return;
    const targetCpId = activeCalibrateCpId || sortedCheckpoints[0]?.id;
    if (!targetCpId) return;

    const rect = mapContainerRef.current.getBoundingClientRect();
    const x = Math.max(3, Math.min(97, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.max(4, Math.min(96, Math.round(((e.clientY - rect.top) / rect.height) * 100)));

    dragPinRef.current = { cpId: targetCpId, x, y };
    setDragPinCoords({ cpId: targetCpId, x, y });
    setDraggingCpId(targetCpId);
    soundEffects.playKeyTap();
  };

  // Quick Isolated Capture by Referees on the Map
  const handleIsolatedCapture = () => {
    const bibNum = parseInt(captureBibInput, 10);
    if (isNaN(bibNum) || bibNum <= 0) {
      soundEffects.playWarningBeep();
      return;
    }
    const comp = raceState.competitors.find((c) => c.bib === bibNum);
    recordPass(bibNum, captureSelectedCpId);
    soundEffects.playSuccessBeep();
    setCaptureFeedback(`✓ Registrado #${bibNum} ${comp ? `(${comp.name})` : ''} en ${
      sortedCheckpoints.find((c) => c.id === captureSelectedCpId)?.code || 'CP'
    }`);
    setCaptureBibInput('');
    setTimeout(() => setCaptureFeedback(null), 3000);
  };

  // Copy share link
  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicShareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 md:py-6">
      {/* Top Banner: Mode switcher & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
              <MapPin className="w-6 h-6 text-emerald-400" />
              <span>Mapa de Ruta & Recorrido Virtual</span>
            </h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-mono-numbers">
              En Vivo
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Visualización gráfica del circuito ciclista, seguimiento de atletas para el público y calibración de puestos de control.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {/* Spectator QR Share Button */}
          <button
            onClick={() => setShowQrModal(true)}
            className="px-3 py-2 text-xs font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm"
            title="Compartir enlace y código QR con familiares y público"
          >
            <QrCode className="w-4 h-4 text-emerald-400" />
            <span>Código QR Público</span>
          </button>

          {/* Isolated Capture Modal Trigger (Zero Distractions Rule) */}
          <button
            onClick={() => {
              setCaptureSelectedCpId(activeCheckpointId);
              setShowCaptureModal(true);
            }}
            className="px-3.5 py-2 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm"
            title="Ventana aislada para jueces: registrar paso en este mapa sin distractores"
          >
            <Crosshair className="w-4 h-4 text-emerald-400" />
            <span>Captura en Mapa</span>
          </button>

          {/* Mode Switcher: Spectator Tracking vs. Pin Calibration */}
          {!isPublicView && (
            <div className="flex items-center p-1 bg-slate-900 border border-slate-800 rounded-xl">
              <button
                onClick={() => setMode('spectator')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
                  mode === 'spectator'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Modo Espectador</span>
              </button>
              <button
                onClick={() => setMode('calibrate')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
                  mode === 'calibrate'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Ubicar Pines</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Calibration Controls Bar (Visible only when in 'calibrate' mode) */}
      {mode === 'calibrate' && !isPublicView && (
        <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-4 mb-5 shadow-xl animate-in fade-in duration-150">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                <Crosshair className="w-4 h-4 text-amber-400" />
                <span>Modo Calibración de Pines de Checkpoint</span>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Selecciona un punto de control y <strong>haz clic en el mapa</strong> o <strong>arrastra el pin</strong> para colocarlo exactamente donde se ubica el juez en tu circuito oficial.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Checkpoint selector for quick click placement */}
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {sortedCheckpoints.map((cp, idx) => {
                  const isSelected = activeCalibrateCpId === cp.id;
                  return (
                    <button
                      key={cp.id}
                      onClick={() => {
                        setActiveCalibrateCpId(cp.id);
                        soundEffects.playKeyTap();
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-300 scale-105 shadow-md'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      <CheckpointBadge checkpoint={cp} index={idx} size="xs" />
                      <span className="font-mono text-[11px]">Km {cp.km.toFixed(1)}</span>
                    </button>
                  );
                })}
              </div>

              {/* Digital placement indicator badge */}
              {activeCalibrateCpId && (
                <div className="flex items-center gap-1.5 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-xs">
                  <span className="text-[11px] text-slate-400 font-medium">
                    Toca o arrastra en el mapa para ubicar:
                  </span>
                  <span className="text-[11px] font-mono-numbers text-amber-400 font-extrabold">
                    {(dragPinCoords && dragPinCoords.cpId === activeCalibrateCpId ? dragPinCoords.x : (routeMapConfig.pins[activeCalibrateCpId]?.x ?? 50))}%, {(dragPinCoords && dragPinCoords.cpId === activeCalibrateCpId ? dragPinCoords.y : (routeMapConfig.pins[activeCalibrateCpId]?.y ?? 50))}%
                  </span>
                </div>
              )}

              {/* Upload image button */}
              <label className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg cursor-pointer flex items-center gap-1.5 transition-colors">
                <Upload className="w-3.5 h-3.5 text-emerald-400" />
                <span>{routeMapConfig.imageUrl ? 'Cambiar Foto de Ruta' : 'Subir Mapa / Foto'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleMapImageUpload(file);
                  }}
                />
              </label>

              {routeMapConfig.imageUrl && (
                <button
                  onClick={handleResetToSchematic}
                  className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-rose-400 transition-colors"
                  title="Volver a mapa esquemático predeterminado"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Grid: Left = Map Canvas; Right = Spectator Live Tracking / Athlete Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Left: The Route Map Canvas (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          <div
            ref={mapContainerRef}
            onPointerDown={handleMapPointerDown}
            style={{ touchAction: 'none' }}
            className={`relative w-full aspect-[16/10] sm:aspect-[16/9] bg-slate-950 border-2 rounded-3xl overflow-hidden shadow-2xl select-none transition-all touch-none ${
              mode === 'calibrate'
                ? 'border-amber-500/50 cursor-crosshair ring-1 ring-amber-500/20'
                : 'border-slate-800'
            }`}
          >
            {/* Background 1: User uploaded course image */}
            {routeMapConfig.imageUrl ? (
              <img
                src={routeMapConfig.imageUrl}
                alt="Mapa de circuito ciclista"
                className="w-full h-full object-cover object-center pointer-events-none"
              />
            ) : (
              /* Background 2: High-Def Schematic Triathlon Cycling Circuit SVG */
              <div className="w-full h-full relative bg-radial from-slate-900 via-slate-950 to-slate-950 flex items-center justify-center pointer-events-none">
                <svg
                  className="w-full h-full opacity-90"
                  viewBox="0 0 1000 600"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  {/* Decorative coastline / terrain contour */}
                  <path
                    d="M-50,120 Q200,60 450,140 T950,90 L1050,0 L-50,0 Z"
                    fill="#0f172a"
                    opacity="0.6"
                  />
                  <path
                    d="M-50,500 Q300,560 650,490 T1050,540 L1050,650 L-50,650 Z"
                    fill="#032b21"
                    opacity="0.3"
                  />
                  <path
                    d="M0,520 Q400,580 800,510 T1050,570"
                    stroke="#10b981"
                    strokeWidth="1.5"
                    strokeDasharray="6 6"
                    opacity="0.25"
                  />

                  {/* Circuit Road Track Shadow & Outer Glow */}
                  <path
                    d="M 180,330 C 180,180 320,120 480,120 C 640,120 820,180 820,300 C 820,440 680,480 500,480 C 320,480 180,450 180,330 Z"
                    stroke="#022c22"
                    strokeWidth="36"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Asphalt Track */}
                  <path
                    d="M 180,330 C 180,180 320,120 480,120 C 640,120 820,180 820,300 C 820,440 680,480 500,480 C 320,480 180,450 180,330 Z"
                    stroke="#1e293b"
                    strokeWidth="24"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Road Center Dotted Guide Line */}
                  <path
                    d="M 180,330 C 180,180 320,120 480,120 C 640,120 820,180 820,300 C 820,440 680,480 500,480 C 320,480 180,450 180,330 Z"
                    stroke="#10b981"
                    strokeWidth="3"
                    strokeDasharray="14 12"
                    opacity="0.75"
                  />

                  {/* Direction of flow arrows */}
                  <g fill="#10b981" opacity="0.6">
                    <polygon points="340,116 355,120 340,124" />
                    <polygon points="824,310 820,325 816,310" />
                    <polygon points="630,484 615,480 630,476" />
                    <polygon points="176,310 180,295 184,310" />
                  </g>

                  {/* Start / Finish Transition Area Marker */}
                  <g transform="translate(180, 330)">
                    <rect x="-14" y="-20" width="28" height="40" fill="#0f172a" rx="4" stroke="#e2e8f0" strokeWidth="1.5" />
                    <line x1="-14" y1="-10" x2="14" y2="-10" stroke="#f59e0b" strokeWidth="2" strokeDasharray="3 3" />
                    <line x1="-14" y1="0" x2="14" y2="0" stroke="#f59e0b" strokeWidth="2" strokeDasharray="3 3" />
                    <line x1="-14" y1="10" x2="14" y2="10" stroke="#f59e0b" strokeWidth="2" strokeDasharray="3 3" />
                  </g>
                </svg>
              </div>
            )}

            {/* Checkpoint Interactive Pins */}
            {sortedCheckpoints.map((cp, idx) => {
              const pin = (dragPinCoords && dragPinCoords.cpId === cp.id)
                ? { x: dragPinCoords.x, y: dragPinCoords.y }
                : (routeMapConfig.pins[cp.id] || { x: 20 + idx * 20, y: 50 });
              const isSelectedForCalibration = activeCalibrateCpId === cp.id;
              const isCurrentRefereeCp = activeCheckpointId === cp.id;

              // Check if selected competitor's latest pass was at this CP
              const isAthleteLastSeenHere =
                competitorProgress &&
                competitorProgress.lastPass &&
                competitorProgress.lastPass.checkpointId === cp.id;

              // Total passes recorded at this checkpoint
              const passesCount = raceState.records.filter((r) => r.checkpointId === cp.id).length;

              const isBeingDragged = draggingCpId === cp.id;

              return (
                <div
                  key={cp.id}
                  style={{
                    left: `${pin.x}%`,
                    top: `${pin.y}%`,
                    transform: 'translate(-50%, -50%)',
                    touchAction: 'none',
                  }}
                  onPointerDown={(e) => handlePinPointerDown(cp.id, e)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (mode === 'calibrate') {
                      setActiveCalibrateCpId(cp.id);
                      soundEffects.playKeyTap();
                    } else {
                      setActiveCheckpointId(cp.id);
                      soundEffects.playKeyTap();
                    }
                  }}
                  className={`absolute z-20 flex flex-col items-center group transition-transform touch-none select-none ${
                    mode === 'calibrate'
                      ? isBeingDragged
                        ? 'cursor-grabbing scale-125 z-40'
                        : 'cursor-grab hover:scale-110 active:scale-125'
                      : 'cursor-pointer hover:scale-105'
                  }`}
                >
                  {/* Glowing Pulse Ring if athlete was last seen here */}
                  {isAthleteLastSeenHere && (
                    <div className="absolute -inset-4 rounded-full bg-emerald-400/30 animate-ping pointer-events-none" />
                  )}

                  {/* Pin Bubble: Solid colored circle with letter */}
                  <div
                    className={`relative w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center font-black text-xs sm:text-sm text-white shadow-2xl transition-all ring-2 ring-white/40 ${
                      isAthleteLastSeenHere
                        ? 'ring-4 ring-emerald-400 scale-125 shadow-emerald-500/50'
                        : isBeingDragged || isSelectedForCalibration
                        ? 'ring-4 ring-amber-400 scale-125 shadow-amber-500/50'
                        : isCurrentRefereeCp
                        ? 'ring-4 ring-emerald-400 shadow-emerald-500/30'
                        : 'hover:scale-110 shadow-black/60'
                    }`}
                    style={{
                      backgroundColor: getCheckpointColor(cp, idx),
                      textShadow: '0 1px 2px rgba(0,0,0,0.6)',
                    }}
                  >
                    {getCheckpointCode(cp, idx)}
                  </div>

                  {/* Pin Label Card with Km */}
                  <div className="mt-1 px-2 py-0.5 rounded-md bg-slate-950/90 border border-slate-800 text-[10px] text-slate-200 font-mono-numbers whitespace-nowrap shadow-md pointer-events-none">
                    <span>Km {cp.km.toFixed(1)}</span>
                    <span className="text-slate-500 mx-1">·</span>
                    <span className="text-emerald-400 font-bold">{passesCount}</span>
                  </div>

                  {/* Floating badge if selected athlete is currently here */}
                  {isAthleteLastSeenHere && selectedCompetitor && (
                    <div className="absolute -top-11 z-30 px-2.5 py-1 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs shadow-2xl flex items-center gap-1.5 whitespace-nowrap animate-bounce">
                      <span>🚴</span>
                      <span>#{selectedCompetitor.bib} {selectedCompetitor.name.split(' ')[0]}</span>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Map Legend Overlay */}
            <div className="absolute bottom-3 left-3 z-10 bg-slate-950/80 backdrop-blur-md border border-slate-800 rounded-xl px-3 py-1.5 text-[11px] text-slate-300 flex items-center gap-3 pointer-events-none">
              <span className="flex items-center gap-1.5 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                <span>Puntos de Control</span>
              </span>
              <span className="text-slate-600">|</span>
              <span className="font-mono-numbers text-slate-400">
                Vuelta de {(sortedCheckpoints[sortedCheckpoints.length - 1]?.km || 10).toFixed(1)} km
              </span>
            </div>
          </div>

          {/* Quick Info bar below map */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-400 px-2 gap-2">
            <span>
              Toca cualquier punto del mapa para seleccionarlo o utiliza el buscador para rastrear el progreso de un atleta.
            </span>
            {routeMapConfig.imageUrl && (
              <span className="text-emerald-400 font-medium flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                Mapa oficial cargado
              </span>
            )}
          </div>
        </div>

        {/* Right: Spectator Athlete Tracker & Search Panel (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          
          {/* Athlete Search & Filter Box */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Search className="w-4 h-4 text-emerald-400" />
                Seguimiento de Atleta
              </span>
              <span className="text-[11px] text-slate-400 font-mono-numbers">
                {filteredAthletes.length} competidores
              </span>
            </div>

            {/* Input Search */}
            <div className="relative mb-3">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={athleteSearch}
                onChange={(e) => setAthleteSearch(e.target.value)}
                placeholder="Buscar por dorsal (#) o nombre..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1 mb-3">
              <button
                onClick={() => setSelectedCategoryFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  selectedCategoryFilter === 'all'
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Todas
              </button>
              {raceState.categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategoryFilter(cat.name)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    selectedCategoryFilter === cat.name
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Compact Athletes Selection List */}
            <div className="max-h-40 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
              {filteredAthletes.length === 0 ? (
                <div className="text-center py-4 text-xs text-slate-500">
                  No se encontraron atletas.
                </div>
              ) : (
                filteredAthletes.map((athlete) => {
                  const isSelected = selectedBib === athlete.bib;
                  const passes = raceState.records.filter((r) => r.bib === athlete.bib);
                  const last = passes[passes.length - 1];

                  return (
                    <button
                      key={athlete.id}
                      onClick={() => {
                        setSelectedBib(athlete.bib);
                        soundEffects.playKeyTap();
                      }}
                      className={`w-full text-left p-2 rounded-xl flex items-center justify-between text-xs transition-colors ${
                        isSelected
                          ? 'bg-emerald-500/20 border border-emerald-500/50 text-white'
                          : 'bg-slate-950/60 hover:bg-slate-800/80 text-slate-300 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="font-extrabold font-mono-numbers text-emerald-400 bg-slate-900 px-1.5 py-0.5 rounded border border-slate-800">
                          #{athlete.bib}
                        </span>
                        <span className="font-semibold truncate">{athlete.name}</span>
                      </div>
                      <span className="text-[10px] font-mono-numbers text-slate-400 shrink-0 ml-2">
                        {last ? last.timeFormatted.split('.')[0] : 'Sin pasos'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Selected Athlete Showcase Live Card */}
          {selectedCompetitor && competitorProgress ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col justify-between">
              <div>
                {/* Header Badge */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs uppercase font-extrabold text-emerald-400 flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                    Posición en Vivo
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-mono-numbers">
                    {selectedCompetitor.category}
                  </span>
                </div>

                {/* Athlete Name & Bib */}
                <div className="flex items-baseline gap-2 mb-2">
                  <span className="text-3xl font-extrabold text-white font-mono-numbers">
                    #{selectedCompetitor.bib}
                  </span>
                  <span className="text-lg font-bold text-slate-100 truncate">
                    {selectedCompetitor.name}
                  </span>
                </div>
                {selectedCompetitor.club && (
                  <div className="text-xs text-slate-400 mb-4">
                    Club: <strong className="text-slate-300">{selectedCompetitor.club}</strong>
                  </div>
                )}

                {/* Progress Stats Grid */}
                <div className="grid grid-cols-2 gap-2.5 bg-slate-950 p-3 rounded-xl border border-slate-800/80 mb-4 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                      Vueltas Reglamentarias
                    </span>
                    <span className="text-sm font-extrabold text-white font-mono-numbers mt-0.5 block">
                      {competitorProgress.isComplete ? (
                        <span className="text-emerald-400">
                          {competitorProgress.completedLaps} / {selectedCompetitor.targetLaps} completadas
                        </span>
                      ) : competitorProgress.totalPasses > 0 ? (
                        <span>
                          Vuelta {competitorProgress.completedLaps + 1} en curso <span className="text-xs font-normal text-slate-400">({competitorProgress.completedLaps}/{selectedCompetitor.targetLaps})</span>
                        </span>
                      ) : (
                        <span className="text-slate-500">0 / {selectedCompetitor.targetLaps}</span>
                      )}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                      Último Punto de Control
                    </span>
                    {competitorProgress.lastPass ? (
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <CheckpointBadge
                          checkpoint={raceState.checkpoints.find(
                            (c) => c.id === competitorProgress.lastPass?.checkpointId
                          )}
                          size="sm"
                        />
                        <span className="text-xs font-bold text-white truncate">
                          {competitorProgress.lastCheckpointName}
                        </span>
                      </div>
                    ) : (
                      <span className="text-sm font-semibold text-slate-500 mt-0.5 block">
                        En espera
                      </span>
                    )}
                  </div>

                  <div className="col-span-2 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Hora último cruce:</span>
                    <span className="font-mono-numbers font-bold text-white">
                      {competitorProgress.lastPass ? competitorProgress.lastPass.timeFormatted : 'Pendiente'}
                    </span>
                  </div>
                </div>

                {/* Laps Progress Bar */}
                <div className="mb-4">
                  <div className="flex justify-between text-[10px] text-slate-400 font-semibold mb-1">
                    <span>Avance de la Etapa de Ciclismo</span>
                    <span className="font-mono-numbers">
                      {Math.min(
                        100,
                        Math.round((competitorProgress.completedLaps / selectedCompetitor.targetLaps) * 100)
                      )}
                      %
                    </span>
                  </div>
                  <div className="h-2.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            5,
                            (competitorProgress.completedLaps / selectedCompetitor.targetLaps) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Recent Checkpoints timeline */}
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Historial de Cruces de este Atleta
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {competitorProgress.records.length === 0 ? (
                      <div className="text-xs text-slate-500 py-2">
                        Aún no se registran pasos para este dorsal.
                      </div>
                    ) : (
                      [...competitorProgress.records]
                        .reverse()
                        .map((rec) => {
                          const cpObj = sortedCheckpoints.find((c) => c.id === rec.checkpointId);
                          return (
                            <div
                              key={rec.id}
                              className="flex items-center justify-between p-2 rounded-lg bg-slate-950/70 border border-slate-800/80 text-[11px]"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-emerald-400 font-mono-numbers">
                                  {cpObj?.code || 'CP'}
                                </span>
                                <span className="text-slate-300 truncate max-w-[120px]">
                                  {cpObj?.name || 'Punto'}
                                </span>
                                <span className="text-slate-500">· V{rec.lapNumber}</span>
                              </div>
                              <span className="font-mono-numbers text-slate-400">
                                {rec.timeFormatted.split('.')[0]}
                              </span>
                            </div>
                          );
                        })
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 text-center text-slate-500">
              <Flag className="w-8 h-8 mx-auto mb-2 opacity-40 text-slate-400" />
              <div className="text-sm font-semibold text-slate-300">Selecciona un Atleta</div>
              <p className="text-xs text-slate-500 mt-1">
                Elige un ciclista de la lista para ver su recorrido virtual, vuelta actual y puntos cruzados en tiempo real.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* QR Code & Share Modal for Spectators */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl relative">
            <button
              onClick={() => setShowQrModal(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center mb-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-3">
                <QrCode className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white">
                Recorrido Virtual para Familiares y Público
              </h3>
              <p className="text-xs text-slate-300 mt-1">
                Escanea con la cámara de cualquier teléfono móvil para abrir el seguimiento en vivo sin necesidad de instalar aplicaciones.
              </p>
            </div>

            {/* QR Code Display Canvas */}
            <div className="bg-white p-4 rounded-2xl w-fit mx-auto shadow-inner mb-4 flex items-center justify-center">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="Código QR de seguimiento público" className="w-56 h-56" />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-slate-400 text-xs font-semibold">
                  Generando código QR...
                </div>
              )}
            </div>

            {/* Share Link Copy Box */}
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl p-2 mb-4">
              <input
                type="text"
                readOnly
                value={publicShareUrl}
                className="bg-transparent text-xs text-slate-300 px-2 flex-1 outline-none font-mono-numbers truncate"
              />
              <button
                onClick={handleCopyLink}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors shrink-0"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? '¡Copiado!' : 'Copiar'}</span>
              </button>
            </div>

            <div className="text-center">
              <button
                onClick={() => setShowQrModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Isolated Judge Quick-Capture Modal (Zero Distractions) */}
      {showCaptureModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowCaptureModal(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <Crosshair className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Captura en Punto de Control</h3>
                <span className="text-[11px] text-slate-400">Ventana dedicada de arbitraje</span>
              </div>
            </div>

            {/* Checkpoint selector inside modal */}
            <div className="mb-4">
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Selecciona Punto de Control:
              </label>
              <select
                value={captureSelectedCpId}
                onChange={(e) => setCaptureSelectedCpId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-semibold focus:outline-none focus:border-emerald-500"
              >
                {sortedCheckpoints.map((cp, idx) => (
                  <option key={cp.id} value={cp.id}>
                    Punto {getCheckpointCode(cp, idx)}: {cp.name} (Km {cp.km.toFixed(1)})
                  </option>
                ))}
              </select>
            </div>

            {/* Numeric Bib Input */}
            <div className="mb-4">
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Número de Dorsal del Ciclista:
              </label>
              <input
                type="number"
                inputMode="numeric"
                autoFocus
                value={captureBibInput}
                onChange={(e) => setCaptureBibInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleIsolatedCapture();
                }}
                placeholder="Ej. 101"
                className="w-full bg-slate-950 border-2 border-slate-700 rounded-xl p-3 text-center text-3xl font-extrabold text-white font-mono-numbers focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {captureFeedback && (
              <div className="mb-3 p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold text-center animate-in fade-in duration-100">
                {captureFeedback}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowCaptureModal(false)}
                className="flex-1 py-2.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition-colors"
              >
                Cerrar
              </button>
              <button
                onClick={handleIsolatedCapture}
                disabled={!captureBibInput}
                className="flex-2 py-2.5 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 rounded-xl transition-colors flex items-center justify-center gap-1.5 shadow-md shadow-emerald-500/20"
              >
                <span>Registrar Paso</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
