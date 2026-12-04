/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CategoryRule,
  Checkpoint,
  Competitor,
  PassRecord,
  RaceState,
  RouteMapConfig,
  SavedRaceSummary,
  WsClientAction,
  WsServerMessage,
} from '../types/triathlon.ts';
import {
  INITIAL_CATEGORIES,
  INITIAL_CHECKPOINTS,
  INITIAL_COMPETITORS,
  calculateNextLapNumber,
  getStartCheckpoint,
  validateCheckpointSequence,
} from '../utils/arbitration.ts';
import { processRaceEventStream, ConsolidatedRaceState } from '../utils/raceAnalytics.ts';

import {
  syncRaceToCloud,
  syncPassToCloud,
  deletePassFromCloud,
  subscribeToRaceDocument,
  subscribeToRacePasses,
  fetchAllCloudRaces,
} from '../services/firestoreRaceService.ts';

const OFFLINE_QUEUE_KEY = 'trijuez_offline_queue';
export const LOCAL_RACE_CACHE_KEY = 'trijuez_cached_race_state';

interface QueuedPass {
  id: string;
  bib: number;
  checkpointId: string;
  judgeName?: string;
  deviceSessionId?: string;
  timestamp: number;
}

function getOfflineQueue(): QueuedPass[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(queue: QueuedPass[]) {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch (err) {
    console.error('Failed to save offline queue', err);
  }
}

const DEFAULT_STATE: RaceState = {
  raceName: 'Campeonato Nacional de Triatlón — Prueba de Ciclismo',
  raceDate: new Date().toISOString().split('T')[0],
  raceLocation: 'Circuito Costero',
  description: 'Circuito cerrado de ciclismo sobre asfalto. Zona de transición Box T1 activa.',
  weather: '23°C · Despejado y brisa suave',
  organizer: 'Comité Organizador de Triatlón',
  cardThemeColor: '#6366f1',
  startTime: null,
  isLive: true,
  categories: INITIAL_CATEGORIES,
  checkpoints: INITIAL_CHECKPOINTS,
  competitors: INITIAL_COMPETITORS,
  records: [],
  connectedJudges: 1,
  routeMap: {
    defaultBg: 'schematic',
    pins: {
      'cp-1': { x: 18, y: 55 },
      'cp-2': { x: 48, y: 20 },
      'cp-3': { x: 82, y: 50 },
      'cp-4': { x: 50, y: 80 },
    },
  },
};

export function useRealtimeRace() {
  const [raceState, setRaceState] = useState<RaceState>(() => {
    try {
      const cached = localStorage.getItem(LOCAL_RACE_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as RaceState;
        if (parsed && parsed.raceName) {
          return parsed;
        }
      }
    } catch {}
    return DEFAULT_STATE;
  });
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [activeCheckpointId, setActiveCheckpointId] = useState<string>(() => {
    return localStorage.getItem('trijuez_cp_id') || 'cp-1';
  });
  const [judgeName, setJudgeName] = useState<string>(() => {
    return localStorage.getItem('trijuez_judge_name') || 'Oficial en Ruta';
  });
  const [lastPassSummary, setLastPassSummary] = useState<{
    record: PassRecord;
    competitorName: string;
    lapNumber: number;
    isFinalLap: boolean;
    timestamp: number;
  } | null>(null);

  const [savedRaces, setSavedRaces] = useState<SavedRaceSummary[]>([]);
  const [offlinePendingCount, setOfflinePendingCount] = useState<number>(() => getOfflineQueue().length);

  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const sessionIdRef = useRef<string>(
    `session-${Math.random().toString(36).substring(2, 9)}`
  );
  const pendingActionsRef = useRef<WsClientAction[]>([]);

  const activeRaceId = raceState.id || 'race-default';

  // Real-time synchronization with Firestore Cloud
  useEffect(() => {
    if (!activeRaceId) return;

    // 1. Subscribe to active race in Firestore cloud
    const unsubRace = subscribeToRaceDocument(activeRaceId, (cloudData) => {
      setRaceState((prev) => {
        if (!cloudData || !cloudData.raceName) return prev;
        // Safeguard: If local state was edited more recently, do not let an older Firestore doc overwrite it
        const localCachedRaw = localStorage.getItem(LOCAL_RACE_CACHE_KEY);
        if (localCachedRaw) {
          try {
            const cached = JSON.parse(localCachedRaw) as RaceState;
            if (cached && cached.updatedAt && cloudData.updatedAt && cached.updatedAt > (cloudData.updatedAt as number)) {
              return prev;
            }
          } catch {}
        }
        const merged = {
          ...prev,
          ...cloudData,
        };
        try {
          localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(merged));
        } catch {}
        return merged;
      });
    });

    // 2. Subscribe to passes in Firestore cloud
    const unsubPasses = subscribeToRacePasses(activeRaceId, (cloudPasses) => {
      setRaceState((prev) => {
        const merged = {
          ...prev,
          records: cloudPasses || [],
        };
        try {
          localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(merged));
        } catch {}
        return merged;
      });
    });

    // 3. Load all cloud races to supplement saved races
    fetchAllCloudRaces().then((cloudRaces) => {
      if (cloudRaces && cloudRaces.length > 0) {
        setSavedRaces((prev) => {
          const map = new Map<string, SavedRaceSummary>();
          prev.forEach((r) => map.set(r.id, r));
          cloudRaces.forEach((r) => map.set(r.id, r));
          return Array.from(map.values());
        });
      }
    });

    return () => {
      unsubRace();
      unsubPasses();
    };
  }, [activeRaceId]);

  const connect = useCallback(() => {
    if (typeof window === 'undefined') return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;

    try {
      const ws = new WebSocket(wsUrl);
      socketRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);

        // Notify server of client's locally saved active race ID and state
        const preferredRaceId = localStorage.getItem('trijuez_active_race_id');
        try {
          const cachedRaw = localStorage.getItem(LOCAL_RACE_CACHE_KEY);
          const cachedState = cachedRaw ? (JSON.parse(cachedRaw) as RaceState) : undefined;
          if (preferredRaceId || cachedState) {
            ws.send(JSON.stringify({
              type: 'SWITCH_RACE',
              payload: {
                raceId: preferredRaceId || cachedState?.id || 'race-default',
                fallbackState: cachedState,
              },
            }));
          }
        } catch {}

        // Flush any buffered actions queued while reconnecting
        if (pendingActionsRef.current.length > 0) {
          console.log(`[Action Sync] Sincronizando ${pendingActionsRef.current.length} acciones acumuladas...`);
          pendingActionsRef.current.forEach((act) => {
            ws.send(JSON.stringify(act));
          });
          pendingActionsRef.current = [];
        }

        // Auto-flush offline queued passes upon reconnecting
        const pending = getOfflineQueue();
        if (pending.length > 0) {
          console.log(`[Offline Sync] Sincronizando ${pending.length} pases guardados offline...`);
          pending.forEach((queued) => {
            ws.send(JSON.stringify({
              type: 'RECORD_PASS',
              payload: queued,
            }));
          });
          localStorage.removeItem(OFFLINE_QUEUE_KEY);
          setOfflinePendingCount(0);
        }
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as WsServerMessage;

          switch (message.type) {
            case 'INIT_STATE': {
              const incoming = message.payload;
              const preferredRaceId = localStorage.getItem('trijuez_active_race_id');

              // Check if our local cached state is newer than the server's incoming state
              const localCachedRaw = localStorage.getItem(LOCAL_RACE_CACHE_KEY);
              if (localCachedRaw) {
                try {
                  const localState = JSON.parse(localCachedRaw) as RaceState;
                  const localTs = localState.updatedAt || 0;
                  const serverTs = incoming.updatedAt || 0;

                  // If local card was edited and server has an older state or default unedited state:
                  if (localState && localState.raceName && localTs > serverTs) {
                    console.log(`[Sync Safeguard] Preserving local edited race "${localState.raceName}" (${localTs} > ${serverTs})`);
                    // Ensure the server adopts this user-edited state
                    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
                      socketRef.current.send(JSON.stringify({
                        type: 'UPDATE_RACE_CONFIG',
                        payload: localState,
                      }));
                    }
                    if (message.savedRaces) {
                      setSavedRaces(message.savedRaces);
                    }
                    return;
                  }
                } catch {}
              }

              // If client has a specific saved active race ID, and server sent a different race:
              if (preferredRaceId && incoming.id && incoming.id !== preferredRaceId) {
                if (message.savedRaces?.some((r) => r.id === preferredRaceId)) {
                  if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
                    socketRef.current.send(JSON.stringify({
                      type: 'SWITCH_RACE',
                      payload: { raceId: preferredRaceId },
                    }));
                  }
                  if (message.savedRaces) {
                    setSavedRaces(message.savedRaces);
                  }
                  return;
                }
              }

              setRaceState(incoming);
              if (incoming.id) {
                try {
                  localStorage.setItem('trijuez_active_race_id', incoming.id);
                  localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(incoming));
                } catch {}
              }
              if (message.savedRaces) {
                setSavedRaces(message.savedRaces);
              }
              break;
            }

            case 'RACES_LIST_UPDATED':
              setSavedRaces(message.payload.races);
              break;

            case 'PASS_RECORDED': {
              const record = message.payload;
              const { competitorName, lapNumber, isFinalLap } = message.recordSummary;
              setRaceState((prev) => ({
                ...prev,
                records: [...prev.records.filter((r) => r.id !== record.id), record],
              }));
              setLastPassSummary({
                record,
                competitorName,
                lapNumber,
                isFinalLap,
                timestamp: Date.now(),
              });
              break;
            }

            case 'RECORD_DELETED': {
              const { recordId } = message.payload;
              setRaceState((prev) => ({
                ...prev,
                records: prev.records.filter((r) => r.id !== recordId),
              }));
              break;
            }

            case 'COMPETITOR_ADDED': {
              const comp = message.payload;
              setRaceState((prev) => ({
                ...prev,
                competitors: [...prev.competitors.filter((c) => c.id !== comp.id), comp],
              }));
              break;
            }

            case 'COMPETITOR_UPDATED': {
              const updated = message.payload;
              setRaceState((prev) => ({
                ...prev,
                competitors: prev.competitors.map((c) => (c.id === updated.id ? updated : c)),
              }));
              break;
            }

            case 'COMPETITOR_DELETED': {
              const { id } = message.payload;
              setRaceState((prev) => ({
                ...prev,
                competitors: prev.competitors.filter((c) => c.id !== id),
              }));
              break;
            }

            case 'COMPETITORS_IMPORTED': {
              setRaceState((prev) => ({
                ...prev,
                competitors: message.payload,
              }));
              break;
            }

            case 'COMPETITORS_CLEARED': {
              setRaceState((prev) => ({
                ...prev,
                competitors: [],
              }));
              break;
            }

            case 'CHECKPOINTS_UPDATED': {
              setRaceState((prev) => ({
                ...prev,
                checkpoints: message.payload,
              }));
              break;
            }

            case 'CATEGORIES_UPDATED': {
              setRaceState((prev) => ({
                ...prev,
                categories: message.payload,
              }));
              break;
            }

            case 'ROUTE_MAP_UPDATED': {
              setRaceState((prev) => {
                const updated = {
                  ...prev,
                  routeMap: message.payload,
                  updatedAt: Date.now(),
                };
                try {
                  localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(updated));
                } catch {}
                return updated;
              });
              break;
            }

            case 'RACE_CONFIG_UPDATED': {
              setRaceState((prev) => ({
                ...prev,
                ...message.payload,
              }));
              break;
            }

            case 'RECORDS_RESET': {
              setRaceState((prev) => ({
                ...prev,
                records: [],
              }));
              break;
            }

            case 'JUDGES_COUNT': {
              setRaceState((prev) => ({
                ...prev,
                connectedJudges: message.payload.count,
              }));
              break;
            }
          }
        } catch (err) {
          console.error('Error parsing incoming WS message:', err);
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        // Automatic reconnection attempt after 2 seconds
        if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, 2000);
      };

      ws.onerror = () => {
        setIsConnected(false);
        ws.close();
      };
    } catch (err) {
      console.error('WebSocket connection failed:', err);
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = setTimeout(connect, 3000);
    }
  }, []);

  useEffect(() => {
    connect();
    return () => {
      if (socketRef.current) socketRef.current.close();
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    };
  }, [connect]);

  // Save preferences to localStorage
  const handleSetActiveCheckpoint = useCallback((id: string) => {
    setActiveCheckpointId(id);
    localStorage.setItem('trijuez_cp_id', id);
  }, []);

  const handleSetJudgeName = useCallback((name: string) => {
    setJudgeName(name);
    localStorage.setItem('trijuez_judge_name', name);
  }, []);

  // Action dispatcher over WebSocket with optimistic fallback
  const sendAction = useCallback((action: WsClientAction) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(action));
    } else {
      console.warn('WebSocket not open, buffering action locally:', action.type);
      pendingActionsRef.current.push(action);
    }
  }, []);

  const recordPass = useCallback(
    (bib: number, checkpointIdOverride?: string, options?: { hasSequenceCut?: boolean; cutWarning?: string }) => {
      const cpId = checkpointIdOverride || activeCheckpointId;
      const passId = `rec-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const nowTime = Date.now();
      const competitor = raceState.competitors.find((c) => c.bib === bib);
      const startCp = getStartCheckpoint(raceState.checkpoints);
      const startCpId = startCp ? startCp.id : raceState.checkpoints[0]?.id || 'cp-1';

      // Sequence check: Did competitor skip any checkpoint?
      const seqCheck = validateCheckpointSequence(bib, cpId, raceState.records, raceState.checkpoints);
      const hasSequenceCut = options?.hasSequenceCut !== undefined ? options.hasSequenceCut : !seqCheck.isValid;
      const cutWarning = options?.cutWarning || (seqCheck.isValid ? undefined : seqCheck.warning);

      const lapNumber = calculateNextLapNumber(bib, cpId, raceState.records, raceState.checkpoints);
      const pastPassesAtA = raceState.records.filter((r) => r.bib === bib && r.checkpointId === startCpId).length;
      const completedLapsAfterThis = cpId === startCpId ? pastPassesAtA : Math.max(0, pastPassesAtA - 1);
      const isFinalLap = competitor ? (cpId === startCpId && completedLapsAfterThis >= competitor.targetLaps) : false;

      const optimisticRecord: PassRecord = {
        id: passId,
        bib,
        checkpointId: cpId,
        timestamp: nowTime,
        timeFormatted: new Date(nowTime).toTimeString().split(' ')[0] + '.' + String(Math.floor((nowTime % 1000) / 100)),
        lapNumber,
        judgeName,
        deviceSessionId: sessionIdRef.current,
        hasSequenceCut,
        cutWarning,
      };

      // Optimistic instant feedback and local cache update
      setRaceState((prev) => {
        const updatedRecords = [...prev.records.filter((r) => r.id !== passId), optimisticRecord];
        const updated = {
          ...prev,
          records: updatedRecords,
        };
        try {
          localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(updated));
        } catch {}
        return updated;
      });

      setLastPassSummary({
        record: optimisticRecord,
        competitorName: competitor ? competitor.name : 'Dorsal #' + bib,
        lapNumber,
        isFinalLap,
        timestamp: nowTime,
      });

      // Sync pass directly to Firestore in the cloud
      syncPassToCloud(activeRaceId, optimisticRecord);

      const payload = {
        id: passId,
        bib,
        checkpointId: cpId,
        judgeName,
        deviceSessionId: sessionIdRef.current,
        hasSequenceCut,
        cutWarning,
      };

      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({
          type: 'RECORD_PASS',
          payload,
        }));
      } else {
        const queue = getOfflineQueue();
        queue.push({
          ...payload,
          timestamp: nowTime,
        });
        saveOfflineQueue(queue);
        setOfflinePendingCount(queue.length);
        console.warn(`[Offline Queue] Pase #${bib} guardado localmente (${queue.length} pendientes)`);
      }
    },
    [activeCheckpointId, judgeName, raceState.competitors, raceState.records, raceState.checkpoints, activeRaceId]
  );

  const deleteRecord = useCallback(
    (recordId: string) => {
      // 1. Immediately update local state in 0ms!
      setRaceState((prev) => {
        const updated = {
          ...prev,
          records: prev.records.filter((r) => r.id !== recordId),
        };
        try {
          localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(updated));
        } catch {}
        return updated;
      });

      // 2. Delete from Firestore cloud
      deletePassFromCloud(activeRaceId, recordId);

      // 3. Broadcast to all other judges via WebSocket
      sendAction({
        type: 'DELETE_RECORD',
        payload: { recordId },
      });
    },
    [sendAction, activeRaceId]
  );

  const addCompetitor = useCallback(
    (comp: Competitor) => {
      setRaceState((prev) => {
        const updated = {
          ...prev,
          competitors: [...prev.competitors.filter((c) => c.id !== comp.id && c.bib !== comp.bib), comp],
        };
        try {
          localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(updated));
        } catch {}
        syncRaceToCloud({
          id: activeRaceId,
          competitors: updated.competitors,
        });
        return updated;
      });
      sendAction({
        type: 'ADD_COMPETITOR',
        payload: comp,
      });
    },
    [sendAction, activeRaceId]
  );

  const updateCompetitor = useCallback(
    (comp: Competitor) => {
      setRaceState((prev) => {
        const updated = {
          ...prev,
          competitors: prev.competitors.map((c) => (c.id === comp.id ? comp : c)),
        };
        try {
          localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(updated));
        } catch {}
        syncRaceToCloud({
          id: activeRaceId,
          competitors: updated.competitors,
        });
        return updated;
      });
      sendAction({
        type: 'UPDATE_COMPETITOR',
        payload: comp,
      });
    },
    [sendAction, activeRaceId]
  );

  const deleteCompetitor = useCallback(
    (id: string) => {
      setRaceState((prev) => {
        const updated = {
          ...prev,
          competitors: prev.competitors.filter((c) => c.id !== id),
        };
        try {
          localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(updated));
        } catch {}
        syncRaceToCloud({
          id: activeRaceId,
          competitors: updated.competitors,
        });
        return updated;
      });
      sendAction({
        type: 'DELETE_COMPETITOR',
        payload: { id },
      });
    },
    [sendAction, activeRaceId]
  );

  const clearAllCompetitors = useCallback(() => {
    setRaceState((prev) => {
      const updated = {
        ...prev,
        competitors: [],
      };
      try {
        localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(updated));
      } catch {}
      syncRaceToCloud({
        id: activeRaceId,
        competitors: [],
      });
      return updated;
    });
    sendAction({
      type: 'CLEAR_ALL_COMPETITORS',
    });
  }, [sendAction, activeRaceId]);

  const importCompetitors = useCallback(
    (competitors: Competitor[]) => {
      setRaceState((prev) => {
        const updated = { ...prev, competitors };
        try {
          localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(updated));
        } catch {}
        return updated;
      });
      syncRaceToCloud({
        id: activeRaceId,
        competitors,
      });
      sendAction({
        type: 'IMPORT_COMPETITORS',
        payload: competitors,
      });
    },
    [sendAction, activeRaceId]
  );

  const updateCheckpoints = useCallback(
    (cps: Checkpoint[]) => {
      sendAction({
        type: 'UPDATE_CHECKPOINTS',
        payload: cps,
      });
    },
    [sendAction]
  );

  const updateCategories = useCallback(
    (cats: CategoryRule[]) => {
      sendAction({
        type: 'UPDATE_CATEGORIES',
        payload: cats,
      });
    },
    [sendAction]
  );

  const updateRaceConfig = useCallback(
    (config: Partial<RaceState>) => {
      const now = Date.now();
      const enriched: Partial<RaceState> = { ...config, updatedAt: now };

      // 1. Instant local state update & persistence
      setRaceState((prev) => {
        const updated = { ...prev, ...enriched };
        try {
          localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(updated));
          if (updated.id) {
            localStorage.setItem('trijuez_active_race_id', updated.id);
          }
        } catch {}
        return updated;
      });

      // 2. Direct Cloud Sync to Firestore
      syncRaceToCloud({
        id: activeRaceId,
        ...enriched,
      });

      // 3. WebSockets broadcast
      sendAction({
        type: 'UPDATE_RACE_CONFIG',
        payload: enriched,
      });
    },
    [sendAction, activeRaceId]
  );

  const setStartTime = useCallback(
    (time: number | null) => {
      setRaceState((prev) => {
        const updated = { ...prev, startTime: time, isLive: time !== null };
        try {
          localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(updated));
        } catch {}
        return updated;
      });
      syncRaceToCloud({
        id: activeRaceId,
        startTime: time || undefined,
        isLive: time !== null,
      });
      sendAction({
        type: 'SET_START_TIME',
        payload: { startTime: time },
      });
    },
    [sendAction, activeRaceId]
  );

  const updateRouteMap = useCallback(
    (config: RouteMapConfig) => {
      const now = Date.now();
      setRaceState((prev) => {
        const updated = {
          ...prev,
          routeMap: config,
          updatedAt: now,
        };
        try {
          localStorage.setItem(LOCAL_RACE_CACHE_KEY, JSON.stringify(updated));
        } catch {}
        return updated;
      });

      syncRaceToCloud({
        id: activeRaceId,
        routeMap: config,
        updatedAt: now,
      });

      sendAction({
        type: 'UPDATE_ROUTE_MAP',
        payload: config,
      });
    },
    [sendAction, activeRaceId]
  );

  const resetRecords = useCallback(() => {
    sendAction({
      type: 'RESET_RECORDS',
    });
  }, [sendAction]);

  // Multi-Race management actions
  const createRace = useCallback(
    (name: string, date: string, location: string, cloneCategories?: boolean) => {
      sendAction({
        type: 'CREATE_RACE',
        payload: { name, date, location, cloneCategories },
      });
    },
    [sendAction]
  );

  const switchRace = useCallback(
    (raceId: string) => {
      try {
        localStorage.setItem('trijuez_active_race_id', raceId);
      } catch {}

      // Optimistic instant state switch if cached
      const cachedRaw = localStorage.getItem(LOCAL_RACE_CACHE_KEY);
      let fallbackState: RaceState | undefined;
      if (cachedRaw) {
        try {
          const parsed = JSON.parse(cachedRaw) as RaceState;
          if (parsed && parsed.id === raceId) {
            fallbackState = parsed;
            setRaceState(parsed);
          }
        } catch {}
      }

      sendAction({
        type: 'SWITCH_RACE',
        payload: { raceId, fallbackState },
      });
    },
    [sendAction]
  );

  const duplicateRace = useCallback(
    (sourceRaceId: string, newName: string) => {
      sendAction({
        type: 'DUPLICATE_RACE',
        payload: { sourceRaceId, newName },
      });
    },
    [sendAction]
  );

  const deleteRace = useCallback(
    (raceId: string) => {
      sendAction({
        type: 'DELETE_RACE',
        payload: { raceId },
      });
    },
    [sendAction]
  );

  const restoreBackup = useCallback(
    (state: RaceState) => {
      sendAction({
        type: 'RESTORE_BACKUP',
        payload: state,
      });
    },
    [sendAction]
  );

  const consolidatedRace = useMemo(() => {
    return processRaceEventStream(
      raceState.competitors,
      raceState.records,
      raceState.checkpoints,
      raceState.startTime
    );
  }, [raceState.competitors, raceState.records, raceState.checkpoints, raceState.startTime]);

  return {
    raceState,
    consolidatedRace,
    isConnected,
    connectedJudges: raceState.connectedJudges,
    offlinePendingCount,
    savedRaces,
    activeCheckpointId,
    setActiveCheckpointId: handleSetActiveCheckpoint,
    judgeName,
    setJudgeName: handleSetJudgeName,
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
    setStartTime,
    resetRecords,
    createRace,
    switchRace,
    duplicateRace,
    deleteRace,
    restoreBackup,
  };
}
