import { clarificationDestination, resourceDestination } from './answer-key-destinations.mjs';
import { parseTimestamp } from '../exam-lifecycle.mjs';

const categories = [
  'Standard 9', 'Standard 10', 'Standard 11 — Science', 'Standard 11 — Commerce',
];

const defaultRows = categories.map(title => ({ title, status: 'unreleased' }));
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function label(value) {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (text && text.length <= 120 && !/[:/\\\p{Cc}]/u.test(text)) return text;
}

function resourceRow(entry) {
  if (!isRecord(entry)) return { title: 'Answer key', status: 'unavailable' };
  const title = label(entry.title) ?? 'Answer key';
  if (entry.published !== true) return { title, status: 'unreleased' };

  const destination = resourceDestination(entry.kind, entry.url);
  if (!destination || !label(entry.title)) return { title, status: 'unavailable' };
  const metadata = [entry.standard, entry.transition, entry.stream, entry.medium, entry.board, entry.paper]
    .map(label).filter(Boolean);
  const publishedAt = parseTimestamp(entry.publishedAt) === null ? undefined : entry.publishedAt;
  return { title, status: 'released', kind: entry.kind, metadata, publishedAt, ...destination };
}

function resourceCatalogue(config, gate) {
  if (config?.enabled === undefined || config?.enabled === false) {
    return { status: 'unreleased', rows: defaultRows };
  }
  if (config.enabled !== true || gate === 'invalid') return { status: 'unavailable', rows: [] };
  if (gate === 'pending') return { status: 'unreleased', rows: defaultRows };
  if (!Array.isArray(config.resources) || !config.resources.length) {
    return { status: 'unavailable', rows: [] };
  }
  const rows = config.resources.map(resourceRow);
  const released = rows.filter(row => row.status === 'released').length;
  if (released === rows.length) return { status: 'released', rows };
  if (released) return { status: 'partial', rows };
  return { status: rows.some(row => row.status === 'unavailable') ? 'unavailable' : 'unreleased', rows };
}

function clarificationState(config, gate) {
  if (config?.enabled === undefined || config?.enabled === false) return { status: 'unreleased' };
  if (config.enabled !== true || gate === 'invalid') return { status: 'unavailable' };
  if (gate === 'pending') return { status: 'unreleased' };
  if (gate === 'closed') return { status: 'closed' };
  const href = clarificationDestination(config.url);
  return href ? { status: 'released', href } : { status: 'unavailable' };
}

export function resolveAnswerKeys(raw, { keysGate = 'open', clarificationGate = 'open' } = {}) {
  if (raw === undefined || raw === '') return { ...resourceCatalogue(), clarification: clarificationState() };
  let config;
  try {
    config = JSON.parse(raw);
  } catch {
    config = null;
  }
  if (!isRecord(config)) return { status: 'unavailable', rows: [], clarification: { status: 'unavailable' } };
  const catalogue = isRecord(config.catalogue) || config.catalogue === undefined
    ? resourceCatalogue(config.catalogue, keysGate) : { status: 'unavailable', rows: [] };
  const clarification = isRecord(config.clarification) || config.clarification === undefined
    ? clarificationState(config.clarification, clarificationGate) : { status: 'unavailable' };
  return { ...catalogue, clarification };
}
