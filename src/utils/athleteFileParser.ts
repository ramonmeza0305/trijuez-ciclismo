/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from 'xlsx';
import * as pdfjsLib from 'pdfjs-dist';
import { CategoryRule, Competitor } from '../types/triathlon.ts';

if (typeof window !== 'undefined') {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
  } catch {
    // Worker fallback
  }
}

const SPORT_KEYWORDS = [
  'triatlón',
  'triatlon',
  'duatlón',
  'duatlon',
  'acuatlón',
  'acuatlon',
  'triatlon individual',
  'triatlón individual',
  'duatlon individual',
  'duatlón individual',
  'individual',
  'relevo',
  'relevos',
  'relevo mixto',
  'aquabike',
  'ironman',
  '70.3',
  'sprint',
  'olímpico',
  'olimpico',
  'promocional',
  'elite',
  'infantil',
  'juvenil',
  'master',
  'sub-23',
  'novatos',
  'libre',
];

function isSportTerm(str: string): boolean {
  const clean = str.toLowerCase().trim();
  return SPORT_KEYWORDS.some((kw) => clean === kw || clean.startsWith(kw) || clean.includes(kw));
}

function isGenderTerm(str: string): boolean {
  const clean = str.toUpperCase().trim();
  return ['M', 'F', 'H', 'V', 'VAR', 'FEM', 'MASC', 'VARONIL', 'FEMENIL', 'MASCULINO', 'FEMENINO'].includes(clean);
}

export function normalizeGender(str?: string): 'M' | 'F' {
  if (!str) return 'M';
  const clean = str.toUpperCase().trim();
  if (clean.startsWith('F') || clean === 'FEM' || clean === 'FEMENIL' || clean === 'FEMENINO') {
    return 'F';
  }
  return 'M';
}

/**
 * Normalizes category name and assigns corresponding target laps
 */
export function matchCategoryAndLaps(
  catString: string | undefined,
  categories: CategoryRule[]
): { category: string; targetLaps: number } {
  if (!catString || !catString.trim()) {
    const def = categories[0];
    return { category: def?.name || 'Olímpico Estándar', targetLaps: def?.totalLaps || 4 };
  }

  const clean = catString.toLowerCase().trim();

  // Direct match against active race categories
  for (const cat of categories) {
    const catLower = cat.name.toLowerCase();
    if (clean.includes(catLower) || catLower.includes(clean)) {
      return { category: cat.name, targetLaps: cat.totalLaps };
    }
  }

  // Common triathlon event patterns
  if (clean.includes('duatlon') || clean.includes('duatlón')) {
    const duat = categories.find((c) => c.name.toLowerCase().includes('duatlón') || c.id === 'sprint');
    return { category: duat?.name || 'Duatlón', targetLaps: duat?.totalLaps || 2 };
  }
  if (clean.includes('sprint') || clean.includes('corto')) {
    const spr = categories.find((c) => c.id === 'sprint');
    return { category: spr?.name || 'Sprint Individual', targetLaps: spr?.totalLaps || 2 };
  }
  if (clean.includes('70.3') || clean.includes('media') || clean.includes('iron') || clean.includes('medio')) {
    const med = categories.find((c) => c.id === 'media_distancia');
    return { category: med?.name || 'Media Distancia (70.3)', targetLaps: med?.totalLaps || 6 };
  }
  if (clean.includes('promo') || clean.includes('infant') || clean.includes('inicia') || clean.includes('relevo')) {
    const pro = categories.find((c) => c.id === 'promocional');
    return { category: pro?.name || 'Promocional / Relevos', targetLaps: pro?.totalLaps || 1 };
  }
  if (clean.includes('triatlon individual') || clean.includes('triatlón individual') || clean.includes('olimpico') || clean.includes('olímpico')) {
    const oli = categories.find((c) => c.id === 'olimpico');
    return { category: oli?.name || 'Olímpico Estándar', targetLaps: oli?.totalLaps || 4 };
  }

  const def = categories[0];
  return { category: catString.trim(), targetLaps: def?.totalLaps || 4 };
}

/**
 * Intelligent line parser that distinguishes Sport Discipline ("Triatlón Individual", "Duatlón")
 * from actual Athlete Names ("Arturo", "Laidon Jonathan", "Bryam", "Carlos")
 */
export function parseTriathlonRowTokens(
  rawTokens: string[],
  categories: CategoryRule[]
): {
  bib: number;
  name: string;
  category: string;
  gender: 'M' | 'F';
  club: string;
  targetLaps: number;
} | null {
  const tokens = rawTokens.map((t) => t.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
  if (tokens.length < 2) return null;

  // 1. Identify Bib Number
  let bibIndex = tokens.findIndex((t) => /^\d{1,4}$/.test(t));
  if (bibIndex === -1) {
    // Check if first token contains #123
    const match = tokens[0].match(/#?(\d{1,4})/);
    if (match) {
      tokens[0] = match[1];
      bibIndex = 0;
    } else {
      return null;
    }
  }

  const bib = parseInt(tokens[bibIndex], 10);
  if (isNaN(bib) || bib <= 0) return null;

  // Remaining tokens after removing bib
  const remaining = tokens.filter((_, idx) => idx !== bibIndex);
  if (remaining.length === 0) return null;

  let athleteName = '';
  let eventOrCategory = '';
  let gender: 'M' | 'F' = 'M';
  let club = '';

  // 2. Identify Gender if present in any token
  const genderIdx = remaining.findIndex((t) => isGenderTerm(t));
  if (genderIdx !== -1) {
    gender = normalizeGender(remaining[genderIdx]);
    remaining.splice(genderIdx, 1);
  }

  // 3. Identify Sport Discipline / Prueba (e.g. "Triatlón Individual", "Duatlón")
  const sportIdx = remaining.findIndex((t) => isSportTerm(t));
  if (sportIdx !== -1) {
    eventOrCategory = remaining[sportIdx];
    remaining.splice(sportIdx, 1);
  }

  // 4. The main remaining token with letters is the Athlete's REAL NAME!
  // In the user's PDF: remaining has ["Arturo"] or ["Laidon Jonathan"] or ["Bryam"]
  if (remaining.length > 0) {
    athleteName = remaining[0];
    if (remaining.length > 1) {
      // Remaining tokens are Club, Association or State
      club = remaining.slice(1).join(' ');
    }
  } else if (eventOrCategory) {
    // If somehow only one token was left and it was tagged as sport, fallback
    athleteName = eventOrCategory;
    eventOrCategory = 'Olímpico Estándar';
  }

  // Fallback category if none was found
  if (!eventOrCategory) {
    eventOrCategory = raceStateCategoryFallback(categories);
  }

  const catInfo = matchCategoryAndLaps(eventOrCategory, categories);

  return {
    bib,
    name: athleteName || `Atleta #${bib}`,
    category: catInfo.category,
    gender,
    club: club || 'Independiente',
    targetLaps: catInfo.targetLaps,
  };
}

function raceStateCategoryFallback(categories: CategoryRule[]): string {
  return categories[0]?.name || 'Olímpico Estándar';
}

/**
 * Parses Excel files (.xlsx, .xls) in milliseconds
 */
export async function parseExcelFile(
  file: File,
  categories: CategoryRule[]
): Promise<Competitor[]> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '' });

  if (!rawRows || rawRows.length === 0) {
    throw new Error('La hoja de cálculo Excel está vacía.');
  }

  const athletes: Competitor[] = [];

  rawRows.forEach((row, idx) => {
    const keys = Object.keys(row);
    const findVal = (terms: string[]) => {
      const key = keys.find((k) => terms.some((t) => k.toLowerCase().trim() === t || k.toLowerCase().includes(t)));
      return key ? String(row[key]).trim() : '';
    };

    const bibStr = findVal(['dorsal', 'bib', 'numero', 'número', 'n°', 'num', 'id', 'código', '#']);

    // Separate Prueba/Modalidad from Nombre del Atleta!
    const pruebaStr = findVal(['prueba', 'modalidad', 'evento', 'deporte']);
    const nameStr = findVal(['nombre', 'atleta', 'competidor', 'apellidos', 'name', 'persona']);
    const catStr = findVal(['categor', 'category', 'rama']) || pruebaStr;
    const genderStr = findVal(['genero', 'género', 'sexo', 'rama', 'm/f', 'gender']);
    const clubStr = findVal(['club', 'equipo', 'team', 'asociaci', 'asoc', 'estado', 'pais']);
    const lapsStr = findVal(['vuelta', 'lap']);

    const bibNum = parseInt(bibStr, 10);
    if (!isNaN(bibNum) && (nameStr || pruebaStr)) {
      // If nameStr accidentally captured a sport name like "Triatlón Individual" while clubStr has the real name
      let finalName = nameStr;
      let finalCat = catStr || pruebaStr;

      if (isSportTerm(finalName) && clubStr && !isSportTerm(clubStr)) {
        // Invert them
        finalCat = finalName;
        finalName = clubStr;
      }

      const catInfo = matchCategoryAndLaps(finalCat, categories);
      const explicitLaps = parseInt(lapsStr, 10);

      athletes.push({
        id: `c-xl-${Date.now()}-${idx}-${bibNum}`,
        bib: bibNum,
        name: finalName || `Atleta #${bibNum}`,
        category: catInfo.category,
        gender: normalizeGender(genderStr),
        club: clubStr && clubStr !== finalName ? clubStr : 'Independiente',
        targetLaps: !isNaN(explicitLaps) && explicitLaps > 0 ? explicitLaps : catInfo.targetLaps,
        status: 'active',
      });
    }
  });

  return athletes;
}

/**
 * Extracts and parses PDF start lists locally in milliseconds using PDF.js
 */
export async function parsePdfFile(
  file: File,
  categories: CategoryRule[]
): Promise<Competitor[]> {
  const arrayBuffer = await file.arrayBuffer();

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
    useSystemFonts: true,
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;
  const rawLines: string[][] = [];

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();

    type TextItem = { str: string; x: number; y: number };
    const items = (textContent.items as any[])
      .filter((item) => item.str && item.str.trim().length > 0)
      .map((item) => ({
        str: item.str.trim(),
        x: Math.round(item.transform[4]),
        y: Math.round(item.transform[5]),
      })) as TextItem[];

    // Sort items top-to-bottom, left-to-right
    items.sort((a, b) => {
      if (Math.abs(a.y - b.y) <= 4) {
        return a.x - b.x;
      }
      return b.y - a.y;
    });

    // Group items into rows by Y coordinate
    const rows: TextItem[][] = [];
    items.forEach((item) => {
      const existingRow = rows.find((r) => Math.abs(r[0].y - item.y) <= 5);
      if (existingRow) {
        existingRow.push(item);
      } else {
        rows.push([item]);
      }
    });

    rows.forEach((row) => {
      row.sort((a, b) => a.x - b.x);
      const tokenStrings = row.map((i) => i.str.trim()).filter(Boolean);
      if (tokenStrings.length > 0) {
        rawLines.push(tokenStrings);
      }
    });
  }

  // Parse token rows into athletes using the triathlon classifier
  const athletes: Competitor[] = [];
  const seenBibs = new Set<number>();

  rawLines.forEach((tokens, idx) => {
    // Skip table header rows
    const firstStr = tokens[0]?.toLowerCase() || '';
    if (firstStr.includes('dorsal') || firstStr.includes('inscritos') || firstStr.includes('lista') || firstStr.includes('start')) {
      return;
    }

    const parsed = parseTriathlonRowTokens(tokens, categories);
    if (parsed && !seenBibs.has(parsed.bib)) {
      athletes.push({
        id: `c-pdf-${Date.now()}-${idx}-${parsed.bib}`,
        ...parsed,
        status: 'active',
      });
      seenBibs.add(parsed.bib);
    }
  });

  return athletes;
}

/**
 * Heuristic parser for pasted text / clipboard
 */
export function parseRosterLines(
  lines: string[],
  categories: CategoryRule[]
): Competitor[] {
  const competitors: Competitor[] = [];
  const seenBibs = new Set<number>();

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    // Split by tabs, semicolons, commas, or multiple spaces
    const delimiter = trimmed.includes('\t') ? '\t' : trimmed.includes(';') ? ';' : trimmed.includes(',') ? ',' : /\s{2,}/;
    const tokens = trimmed.split(delimiter).map((t) => t.trim()).filter(Boolean);

    const parsed = parseTriathlonRowTokens(tokens, categories);
    if (parsed && !seenBibs.has(parsed.bib)) {
      competitors.push({
        id: `c-txt-${Date.now()}-${index}-${parsed.bib}`,
        ...parsed,
        status: 'active',
      });
      seenBibs.add(parsed.bib);
    }
  });

  return competitors;
}
