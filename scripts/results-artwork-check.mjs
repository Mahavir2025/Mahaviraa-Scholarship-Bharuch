import { artworkMetadata, readResultsArtwork } from '../lib/server/results-artwork.mjs';

const publication = process.argv[2];
if (!['provisional', 'final'].includes(publication)) throw new Error('Usage: node scripts/results-artwork-check.mjs provisional|final');
const artwork = await readResultsArtwork({ publication, sample: false });
console.log(JSON.stringify(artworkMetadata(artwork)));
if (artwork.status !== 'available') process.exitCode = 1;
