import { createResultsService } from '../lib/server/results-live.mjs';
import { publicationTimeoutMs } from '../lib/server/results-publication.mjs';

// Signed metadata only. No student rows or spreadsheet headers are read.
process.env.NODE_ENV ??= 'development';
try {
  const publication = await createResultsService({ timeoutMs: publicationTimeoutMs }).publicationStatus();
  console.log(JSON.stringify({ publication }));
} catch (error) {
  console.error(JSON.stringify({ code: error?.code === 'UNPUBLISHED' ? 'UNPUBLISHED' : 'UNAVAILABLE' }));
  process.exitCode = 1;
}
