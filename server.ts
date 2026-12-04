/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import {
  INITIAL_CATEGORIES,
  INITIAL_CHECKPOINTS,
  INITIAL_COMPETITORS,
  calculateNextLapNumber,
  formatTimeHHMMSSMS,
  generateRaceReportCSV,
  getStartCheckpoint,
  validateCheckpointSequence,
} from './src/utils/arbitration.ts';
import {
  Competitor,
  PassRecord,
  RaceState,
  RouteMapConfig,
  SavedRaceSummary,
  WsClientAction,
} from './src/types/triathlon.ts';
import { raceStorage } from './src/server/raceStorage.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProduction = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

// Seed realistic initial passes so the arbitration table is immediately live
const now = Date.now();
const raceStartTime = now - 42 * 60 * 1000; // race started 42 mins ago

const initialRecords: PassRecord[] = [
  // Bib 201 (Sprint, 2 vueltas): Completó ambas vueltas
  { id: 'rec-1', bib: 201, checkpointId: 'cp-1', timestamp: raceStartTime + 1000 * 60, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60), lapNumber: 1, judgeName: 'Juez Salida T1' },
  { id: 'rec-2', bib: 201, checkpointId: 'cp-2', timestamp: raceStartTime + 1000 * 60 * 7, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 7), lapNumber: 1, judgeName: 'Juez Retorno Norte' },
  { id: 'rec-3', bib: 201, checkpointId: 'cp-3', timestamp: raceStartTime + 1000 * 60 * 12, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 12), lapNumber: 1, judgeName: 'Juez Puente Mirador' },
  { id: 'rec-4', bib: 201, checkpointId: 'cp-4', timestamp: raceStartTime + 1000 * 60 * 16, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 16), lapNumber: 1, judgeName: 'Juez Meta Intermedia' },
  { id: 'rec-5', bib: 201, checkpointId: 'cp-1', timestamp: raceStartTime + 1000 * 60 * 17, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 17), lapNumber: 2, judgeName: 'Juez Salida T1' },
  { id: 'rec-6', bib: 201, checkpointId: 'cp-2', timestamp: raceStartTime + 1000 * 60 * 23, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 23), lapNumber: 2, judgeName: 'Juez Retorno Norte' },
  { id: 'rec-7', bib: 201, checkpointId: 'cp-3', timestamp: raceStartTime + 1000 * 60 * 28, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 28), lapNumber: 2, judgeName: 'Juez Puente Mirador' },
  { id: 'rec-8', bib: 201, checkpointId: 'cp-4', timestamp: raceStartTime + 1000 * 60 * 32, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 32), lapNumber: 2, judgeName: 'Juez Meta Intermedia' },
  { id: 'rec-8b', bib: 201, checkpointId: 'cp-1', timestamp: raceStartTime + 1000 * 60 * 34, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 34), lapNumber: 2, judgeName: 'Juez Salida / Meta T1' },

  // Bib 101 (Olímpico, 4 vueltas): En vuelta 2
  { id: 'rec-9', bib: 101, checkpointId: 'cp-1', timestamp: raceStartTime + 1000 * 60 * 2, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 2), lapNumber: 1, judgeName: 'Juez Salida T1' },
  { id: 'rec-10', bib: 101, checkpointId: 'cp-2', timestamp: raceStartTime + 1000 * 60 * 8, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 8), lapNumber: 1, judgeName: 'Juez Retorno Norte' },
  { id: 'rec-11', bib: 101, checkpointId: 'cp-3', timestamp: raceStartTime + 1000 * 60 * 13, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 13), lapNumber: 1, judgeName: 'Juez Puente Mirador' },
  { id: 'rec-12', bib: 101, checkpointId: 'cp-4', timestamp: raceStartTime + 1000 * 60 * 18, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 18), lapNumber: 1, judgeName: 'Juez Meta Intermedia' },
  { id: 'rec-13', bib: 101, checkpointId: 'cp-1', timestamp: raceStartTime + 1000 * 60 * 19, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 19), lapNumber: 2, judgeName: 'Juez Salida T1' },
  { id: 'rec-14', bib: 101, checkpointId: 'cp-2', timestamp: raceStartTime + 1000 * 60 * 26, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 26), lapNumber: 2, judgeName: 'Juez Retorno Norte' },

  // Bib 102 (Olímpico): En vuelta 2
  { id: 'rec-15', bib: 102, checkpointId: 'cp-1', timestamp: raceStartTime + 1000 * 60 * 3, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 3), lapNumber: 1, judgeName: 'Juez Salida T1' },
  { id: 'rec-16', bib: 102, checkpointId: 'cp-2', timestamp: raceStartTime + 1000 * 60 * 9, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 9), lapNumber: 1, judgeName: 'Juez Retorno Norte' },
  { id: 'rec-17', bib: 102, checkpointId: 'cp-3', timestamp: raceStartTime + 1000 * 60 * 14, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 14), lapNumber: 1, judgeName: 'Juez Puente Mirador' },
  { id: 'rec-18', bib: 102, checkpointId: 'cp-4', timestamp: raceStartTime + 1000 * 60 * 20, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 20), lapNumber: 1, judgeName: 'Juez Meta Intermedia' },

  // Bib 202 (Sprint): Omite CP2 en V1 (anomalía demostrativa de arbitraje)
  { id: 'rec-19', bib: 202, checkpointId: 'cp-1', timestamp: raceStartTime + 1000 * 60 * 4, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 4), lapNumber: 1, judgeName: 'Juez Salida T1' },
  { id: 'rec-20', bib: 202, checkpointId: 'cp-3', timestamp: raceStartTime + 1000 * 60 * 11, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 11), lapNumber: 1, judgeName: 'Juez Puente Mirador', flagged: true, flagReason: 'Saltó CP2' },
  { id: 'rec-21', bib: 202, checkpointId: 'cp-4', timestamp: raceStartTime + 1000 * 60 * 17, timeFormatted: formatTimeHHMMSSMS(raceStartTime + 1000 * 60 * 17), lapNumber: 1, judgeName: 'Juez Meta Intermedia' },
];

const INITIAL_ROUTE_MAP: RouteMapConfig = {
  defaultBg: 'schematic',
  pins: {
    'cp-1': { x: 18, y: 55 },
    'cp-2': { x: 48, y: 20 },
    'cp-3': { x: 82, y: 50 },
    'cp-4': { x: 50, y: 80 },
  },
};

// Baseline state if no persistent store exists
const DEFAULT_BASELINE_STATE: RaceState = {
  id: 'race-default',
  raceName: 'Campeonato Nacional de Triatlón — Prueba de Ciclismo',
  raceDate: new Date().toISOString().split('T')[0],
  raceLocation: 'Circuito Costero de la Marina',
  description: 'Circuito cerrado de ciclismo sobre asfalto. Zona de transición Box T1 activa.',
  weather: '23°C · Despejado y brisa suave',
  organizer: 'Comité Organizador de Triatlón',
  cardThemeColor: '#6366f1',
  startTime: raceStartTime,
  isLive: true,
  categories: INITIAL_CATEGORIES,
  checkpoints: INITIAL_CHECKPOINTS,
  competitors: INITIAL_COMPETITORS,
  records: initialRecords,
  connectedJudges: 0,
  routeMap: INITIAL_ROUTE_MAP,
};

// Authoritative race state in memory (restored from disk and synced)
let raceState: RaceState = raceStorage.init(DEFAULT_BASELINE_STATE);

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '30mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });

  // Broadcast helper
  function broadcast(data: unknown) {
    const payload = JSON.stringify(data);
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
  }

  function broadcastJudgesCount() {
    raceState.connectedJudges = wss.clients.size;
    broadcast({ type: 'JUDGES_COUNT', payload: { count: raceState.connectedJudges } });
  }

  function broadcastRacesList() {
    broadcast({
      type: 'RACES_LIST_UPDATED',
      payload: { races: raceStorage.listRaces() },
    });
  }

  wss.on('connection', (ws) => {
    // Send full current state and saved races list on connection
    raceState.connectedJudges = wss.clients.size;
    ws.send(JSON.stringify({ type: 'INIT_STATE', payload: raceState, savedRaces: raceStorage.listRaces() }));
    broadcastJudgesCount();

    ws.on('message', (raw) => {
      try {
        const action = JSON.parse(raw.toString()) as WsClientAction;

        switch (action.type) {
          case 'RECORD_PASS': {
            const { bib, checkpointId, judgeName, deviceSessionId, id: customId, hasSequenceCut, cutWarning } = action.payload;
            const targetId = customId || `rec-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

            // Idempotent safeguard: prevent duplicates from offline replay or duplicate taps
            if (raceState.records.some((r) => r.id === targetId)) {
              return;
            }

            const nowTime = Date.now();
            const startCp = getStartCheckpoint(raceState.checkpoints);
            const startCpId = startCp ? startCp.id : raceState.checkpoints[0]?.id || 'cp-1';
            const lapNumber = calculateNextLapNumber(bib, checkpointId, raceState.records, raceState.checkpoints);
            const pastPassesAtA = raceState.records.filter((r) => r.bib === bib && r.checkpointId === startCpId).length;
            const completedLapsAfterThis = checkpointId === startCpId ? pastPassesAtA : Math.max(0, pastPassesAtA - 1);
            const competitor = raceState.competitors.find((c) => c.bib === bib);
            const isFinalLap = competitor ? (checkpointId === startCpId && completedLapsAfterThis >= competitor.targetLaps) : false;

            // Validate sequence if not explicitly passed
            const seqCheck = validateCheckpointSequence(bib, checkpointId, raceState.records, raceState.checkpoints);
            const computedCut = hasSequenceCut !== undefined ? hasSequenceCut : !seqCheck.isValid;
            const computedWarning = cutWarning || (seqCheck.isValid ? undefined : seqCheck.warning);

            const newRecord: PassRecord = {
              id: targetId,
              bib,
              checkpointId,
              timestamp: nowTime,
              timeFormatted: formatTimeHHMMSSMS(nowTime),
              lapNumber,
              judgeName: judgeName || 'Juez de Ruta',
              deviceSessionId,
              hasSequenceCut: computedCut,
              cutWarning: computedWarning,
            };

            raceState.records.push(newRecord);
            raceStorage.saveActiveRace(raceState);

            broadcast({
              type: 'PASS_RECORDED',
              payload: newRecord,
              recordSummary: {
                bib,
                lapNumber,
                competitorName: competitor ? competitor.name : 'No registrado',
                isFinalLap,
              },
            });
            broadcastRacesList();
            break;
          }

          case 'DELETE_RECORD': {
            const { recordId } = action.payload;
            raceState.records = raceState.records.filter((r) => r.id !== recordId);
            raceStorage.saveActiveRace(raceState);
            broadcast({ type: 'RECORD_DELETED', payload: { recordId } });
            broadcastRacesList();
            break;
          }

          case 'ADD_COMPETITOR': {
            const newComp = action.payload;
            const exists = raceState.competitors.some((c) => c.bib === newComp.bib);
            if (!exists) {
              raceState.competitors.push(newComp);
              raceStorage.saveActiveRace(raceState);
              broadcast({ type: 'COMPETITOR_ADDED', payload: newComp });
              broadcastRacesList();
            }
            break;
          }

          case 'UPDATE_COMPETITOR': {
            const updated = action.payload;
            raceState.competitors = raceState.competitors.map((c) =>
              c.id === updated.id ? updated : c
            );
            raceStorage.saveActiveRace(raceState);
            broadcast({ type: 'COMPETITOR_UPDATED', payload: updated });
            broadcastRacesList();
            break;
          }

          case 'DELETE_COMPETITOR': {
            const { id } = action.payload;
            raceState.competitors = raceState.competitors.filter((c) => c.id !== id);
            raceStorage.saveActiveRace(raceState);
            broadcast({ type: 'COMPETITOR_DELETED', payload: { id } });
            broadcastRacesList();
            break;
          }

          case 'IMPORT_COMPETITORS': {
            const imported = action.payload;
            raceState.competitors = imported;
            raceStorage.saveActiveRace(raceState);
            broadcast({ type: 'COMPETITORS_IMPORTED', payload: imported });
            broadcastRacesList();
            break;
          }

          case 'CLEAR_ALL_COMPETITORS': {
            raceState.competitors = [];
            raceStorage.saveActiveRace(raceState);
            broadcast({ type: 'COMPETITORS_CLEARED' });
            broadcastRacesList();
            break;
          }

          case 'UPDATE_CHECKPOINTS': {
            raceState.checkpoints = action.payload;
            raceStorage.saveActiveRace(raceState);
            broadcast({ type: 'CHECKPOINTS_UPDATED', payload: action.payload });
            break;
          }

          case 'UPDATE_CATEGORIES': {
            raceState.categories = action.payload;
            raceStorage.saveActiveRace(raceState);
            broadcast({ type: 'CATEGORIES_UPDATED', payload: action.payload });
            break;
          }

          case 'UPDATE_RACE_CONFIG': {
            Object.assign(raceState, action.payload);
            raceState.updatedAt = action.payload.updatedAt || Date.now();
            raceStorage.saveActiveRace(raceState);
            broadcast({ type: 'RACE_CONFIG_UPDATED', payload: action.payload });
            broadcast({
              type: 'RACES_LIST_UPDATED',
              payload: { races: raceStorage.listRaces() },
            });
            break;
          }

          case 'SET_START_TIME': {
            raceState.startTime = action.payload.startTime;
            raceState.isLive = action.payload.startTime !== null;
            raceStorage.saveActiveRace(raceState);
            broadcast({
              type: 'RACE_CONFIG_UPDATED',
              payload: { startTime: raceState.startTime, isLive: raceState.isLive },
            });
            break;
          }

          case 'UPDATE_ROUTE_MAP': {
            raceState.routeMap = action.payload;
            raceState.updatedAt = Date.now();
            raceStorage.saveActiveRace(raceState);
            broadcast({ type: 'ROUTE_MAP_UPDATED', payload: action.payload });
            broadcastRacesList();
            break;
          }

          case 'RESET_RECORDS': {
            raceState.records = [];
            raceStorage.saveActiveRace(raceState);
            broadcast({ type: 'RECORDS_RESET' });
            break;
          }

          case 'CREATE_RACE': {
            const { name, date, location, cloneCategories } = action.payload;
            raceState = raceStorage.createRace(
              name,
              date,
              location,
              cloneCategories ? raceState : undefined
            );
            broadcast({
              type: 'INIT_STATE',
              payload: raceState,
              savedRaces: raceStorage.listRaces(),
            });
            break;
          }

          case 'SWITCH_RACE': {
            const requestedId = action.payload.raceId;
            const fallback = action.payload.fallbackState;
            const existing = raceStorage.getRace(requestedId);

            // If client provided a fallback state with edits and client is newer or existing is baseline template
            if (fallback) {
              const clientTimestamp = fallback.updatedAt || 0;
              const serverTimestamp = existing?.updatedAt || 0;
              if (!existing || clientTimestamp >= serverTimestamp) {
                console.log(`[Storage] Adopting newer race state from client for "${fallback.raceName}" (${requestedId})`);
                raceStorage.saveActiveRace(fallback);
              }
            }

            const switched = raceStorage.switchRace(requestedId) || raceStorage.getActiveRace();
            if (switched) {
              raceState = switched;
              broadcast({
                type: 'INIT_STATE',
                payload: raceState,
                savedRaces: raceStorage.listRaces(),
              });
            }
            break;
          }

          case 'DUPLICATE_RACE': {
            const dup = raceStorage.duplicateRace(action.payload.sourceRaceId, action.payload.newName);
            if (dup) {
              raceState = dup;
              broadcast({
                type: 'INIT_STATE',
                payload: raceState,
                savedRaces: raceStorage.listRaces(),
              });
            }
            break;
          }

          case 'DELETE_RACE': {
            const deleted = raceStorage.deleteRace(action.payload.raceId);
            if (deleted) {
              raceState = raceStorage.getActiveRace();
              broadcast({
                type: 'INIT_STATE',
                payload: raceState,
                savedRaces: raceStorage.listRaces(),
              });
            }
            break;
          }

          case 'RESTORE_BACKUP': {
            raceState = raceStorage.restoreBackup(action.payload);
            broadcast({
              type: 'INIT_STATE',
              payload: raceState,
              savedRaces: raceStorage.listRaces(),
            });
            break;
          }
        }
      } catch (err) {
        console.error('Error handling WebSocket message:', err);
      }
    });

    ws.on('close', () => {
      broadcastJudgesCount();
    });

    ws.on('error', (err) => {
      console.error('WebSocket connection error:', err);
    });
  });

  // REST API Endpoints
  app.get('/api/race-state', (_req, res) => {
    raceState.connectedJudges = wss.clients.size;
    res.json(raceState);
  });

  app.get('/api/races', (_req, res) => {
    res.json({
      activeRaceId: raceState.id || 'race-default',
      races: raceStorage.listRaces(),
    });
  });

  app.get('/api/backup', (_req, res) => {
    const backupJson = JSON.stringify(raceState, null, 2);
    const filename = `Respaldo_${raceState.raceName.replace(/[^a-zA-Z0-9]/g, '_')}_${raceState.raceDate}.json`;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(backupJson);
  });

  app.post('/api/restore', (req, res) => {
    if (req.body && req.body.raceName && req.body.checkpoints) {
      raceState = raceStorage.restoreBackup(req.body as RaceState);
      broadcast({ type: 'INIT_STATE', payload: raceState, savedRaces: raceStorage.listRaces() });
      res.json({ success: true, activeRace: raceState });
    } else {
      res.status(400).json({ error: 'Formato de respaldo inválido.' });
    }
  });

  app.post('/api/route-map', (req, res) => {
    raceState.routeMap = req.body;
    raceStorage.saveActiveRace(raceState);
    broadcast({ type: 'ROUTE_MAP_UPDATED', payload: raceState.routeMap });
    res.json({ success: true, routeMap: raceState.routeMap });
  });

  app.get('/api/export-csv', (_req, res) => {
    const csvContent = generateRaceReportCSV(raceState);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="arbitraje_trijuez_ciclismo.csv"');
    res.send(csvContent);
  });

  app.post('/api/parse-athletes-ai', async (req, res) => {
    try {
      const { base64Data, mimeType, rawText, categories } = req.body;
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY no está configurada.' });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const categoryNames = categories && categories.length > 0
        ? categories.join(', ')
        : 'Olímpico Estándar, Sprint Individual, Media Distancia (70.3), Promocional / Relevos';

      const systemPrompt = `Eres un asistente experto para jueces de triatlón. Extrae de forma exhaustiva y limpia la lista de atletas/competidores de este documento oficial (PDF, tabla, lista de salida o texto).
Categorías válidas del evento: ${categoryNames}.
Para cada atleta extrae:
- bib: número entero del dorsal (ej. 101, 204). Si no tiene número, asígnale un entero correlativo.
- name: nombre completo del atleta (ej. "Carlos Mendoza").
- category: la categoría asignada o la más cercana a las válidas.
- gender: "M" (masculino/varonil) o "F" (femenino/femenil).
- club: club, asociación, equipo o estado si aparece (sino dejar vacío).
- targetLaps: vueltas requeridas en bicicleta según su categoría (ej. Olímpico: 4, Sprint: 2, 70.3: 6, o 4 por defecto).`;

      const contentsParts: any[] = [];
      if (base64Data && mimeType) {
        contentsParts.push({
          inlineData: {
            mimeType,
            data: base64Data,
          },
        });
        contentsParts.push({
          text: 'Extrae con exactitud todos los competidores de triatlón presentes en este documento.',
        });
      } else if (rawText) {
        contentsParts.push({
          text: `Extrae todos los atletas y sus dorsales del siguiente texto:\n\n${rawText}`,
        });
      } else {
        return res.status(400).json({ error: 'Faltan datos de archivo o texto.' });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: { parts: contentsParts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                bib: { type: Type.INTEGER, description: 'Número de dorsal del atleta' },
                name: { type: Type.STRING, description: 'Nombre completo' },
                category: { type: Type.STRING, description: 'Categoría' },
                gender: { type: Type.STRING, description: 'M o F' },
                club: { type: Type.STRING, description: 'Club o equipo' },
                targetLaps: { type: Type.INTEGER, description: 'Vueltas reglamentarias en bicicleta' },
              },
              required: ['bib', 'name'],
            },
          },
        },
      });

      const parsedJson = JSON.parse(response.text || '[]');
      res.json({ competitors: parsedJson });
    } catch (err: any) {
      console.error('Error procesando atletas con IA:', err);
      res.status(500).json({ error: err.message || 'Error al procesar el archivo.' });
    }
  });

  app.post('/api/records', (req, res) => {
    const { bib, checkpointId, judgeName } = req.body;
    if (!bib || !checkpointId) {
      return res.status(400).json({ error: 'bib y checkpointId son requeridos' });
    }
    const nowTime = Date.now();
    const lapNumber = calculateNextLapNumber(Number(bib), checkpointId, raceState.records, raceState.checkpoints);
    const competitor = raceState.competitors.find((c) => c.bib === Number(bib));

    const newRecord: PassRecord = {
      id: `rec-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      bib: Number(bib),
      checkpointId,
      timestamp: nowTime,
      timeFormatted: formatTimeHHMMSSMS(nowTime),
      lapNumber,
      judgeName: judgeName || 'Juez API',
    };

    raceState.records.push(newRecord);

    broadcast({
      type: 'PASS_RECORDED',
      payload: newRecord,
      recordSummary: {
        bib: Number(bib),
        lapNumber,
        competitorName: competitor ? competitor.name : 'No registrado',
        isFinalLap: false,
      },
    });

    res.json(newRecord);
  });

  app.delete('/api/records/:id', (req, res) => {
    const { id } = req.params;
    raceState.records = raceState.records.filter((r) => r.id !== id);
    broadcast({ type: 'RECORD_DELETED', payload: { recordId: id } });
    res.json({ success: true });
  });

  // Static files or Vite dev middleware
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'))
      ? path.resolve(process.cwd(), 'dist')
      : path.resolve(__dirname, '..');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`TriJuez Ciclismo server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
