import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { resultArtwork } from '../results/artwork.mjs';

// This temporary Genius reference must never become an official result template.
export const referenceArtworkHash = '0032d4c37aa505d0be5e7c2b3ad4705fdd1d8af2ecb48e2bb84be138efea07cc';
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export async function readResultsArtwork({ publication, sample, env = process.env, localPreview = false, root = process.cwd() }) {
  if (!['provisional', 'final'].includes(publication) || typeof sample !== 'boolean') return { status: 'unavailable' };
  try {
    const bytes = await readFile(path.join(root, 'public', 'results', 'result.png'));
    if (bytes.length < 33 || bytes.length > 15 * 1024 * 1024 || !bytes.subarray(0, 8).equals(pngSignature) ||
        bytes.toString('ascii', 12, 16) !== 'IHDR' || bytes.readUInt32BE(16) !== resultArtwork.width ||
        bytes.readUInt32BE(20) !== resultArtwork.height) return { status: 'unavailable' };
    const revision = createHash('sha256').update(bytes).digest('hex');
    const local = localPreview && env.NODE_ENV === 'development' && !env.VERCEL &&
      env.MAHAVIRAA_RESULTS_LOCAL === 'true' && env.MAHAVIRAA_RESULTS_DATASET === 'mahaviraa' &&
      env.MAHAVIRAA_RESULTS_ORIGIN?.startsWith('http://127.0.0.1:');
    if (!sample && !local && revision === referenceArtworkHash) {
      return { status: 'unapproved' };
    }
    return { status: 'available', publication, sample, ...(local && { localPreview: true }), revision, width: resultArtwork.width, height: resultArtwork.height, bytes };
  } catch { return { status: 'unavailable' }; }
}

export function artworkMetadata(artwork) {
  const { bytes: _bytes, ...metadata } = artwork;
  return metadata;
}
