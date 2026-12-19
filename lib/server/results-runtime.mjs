import { resultsDemoEnabled, resultsDemoOptions } from './results-demo.mjs';
import { createResultsPortal, resultsStatus } from './results-portal.mjs';
import { localResultsOptions } from './results-local.mjs';
import { readResultsPublication } from './results-publication.mjs';

export async function resultsRuntime(request, env = process.env, dependencies = {}) {
  if (env.MAHAVIRAA_RESULTS_LOCAL === 'true') {
    const local = localResultsOptions(request, env);
    const host = request.headers.get('host') ?? new URL(request.url).host;
    const options = { ...(local ?? { env: {} }), ...dependencies };
    const availability = await readResultsPublication({ ...options, host });
    return { portal: createResultsPortal(options), status: resultsStatus(options.env, host, availability),
      availability, demo: false, localPreview: !!local };
  }
  const demo = resultsDemoOptions(request, env);
  // An enabled but ineligible development fixture never falls through to a live service.
  if (resultsDemoEnabled(env) && !demo) return { portal: createResultsPortal({ env: {} }), status: resultsStatus({}),
    availability: { status: 'unavailable' }, demo: false };
  const options = { ...(demo ?? { env }), ...dependencies };
  const host = request.headers.get('host') ?? new URL(request.url).host;
  const availability = await readResultsPublication({ ...options, host });
  return { portal: createResultsPortal(options), status: resultsStatus(options.env, host, availability),
    availability, demo: !!demo };
}
