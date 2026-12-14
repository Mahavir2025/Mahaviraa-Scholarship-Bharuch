import { parseTimestamp } from '../exam-lifecycle.mjs';
import { resourceDestination } from './answer-key-destinations.mjs';

const officialKit = {
  title: 'Preparation Kit',
  url: 'https://drive.google.com/drive/folders/1arLiW1lOlkOO6r-VTudRQ97xh9ktB_3d',
};

export function resolvePreparationKit(raw, now) {
  let config = {};
  if (raw) {
    try { config = JSON.parse(raw); } catch { return null; }
  }
  if (!config || typeof config !== 'object' || Array.isArray(config) ||
      (config.enabled !== undefined && config.enabled !== true)) return null;

  const title = config.title === undefined ? officialKit.title : config.title;
  if (typeof title !== 'string' || !title.trim() || title.length > 48 || /[:/\\\p{Cc}]/u.test(title)) return null;
  const destination = resourceDestination('drive-folder', config.url === undefined ? officialKit.url : config.url);
  if (!destination) return null;

  const withdrawAt = config.withdrawAt === undefined ? null : parseTimestamp(config.withdrawAt);
  if (config.withdrawAt !== undefined && (withdrawAt === null || now >= withdrawAt)) return null;

  return { link: { title: title.trim(), href: destination.href }, withdrawAt };
}
