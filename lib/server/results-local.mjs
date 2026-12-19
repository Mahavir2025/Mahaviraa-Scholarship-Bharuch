// Real data is available locally only through the explicit development launcher.
export function localResultsOptions(request, env) {
  const publication = env.MAHAVIRAA_RESULTS_LOCAL_PUBLICATION;
  if (env.NODE_ENV !== 'development' || env.VERCEL || env.MAHAVIRAA_RESULTS_LOCAL !== 'true' ||
      env.MAHAVIRAA_RESULTS_PUBLICATION !== 'off' || env.MAHAVIRAA_RESULTS_DEMO === 'true' ||
      env.MAHAVIRAA_RESULTS_DATASET !== 'mahaviraa' || !['provisional', 'final'].includes(publication)) return null;
  try {
    const url = new URL(request.url);
    const host = request.headers.get('host') ?? url.host;
    const origin = new URL(env.MAHAVIRAA_RESULTS_ORIGIN);
    if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1' || host !== origin.host ||
        !['localhost', '127.0.0.1'].includes(url.hostname) || url.port !== origin.port ||
        ['forwarded', 'x-vercel-forwarded-for'].some(name => request.headers.has(name))) return null;
    const forwarded = request.headers.get('x-forwarded-for');
    const forwardedHost = request.headers.get('x-forwarded-host');
    if ((forwarded && !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(forwarded)) ||
        (forwardedHost && forwardedHost !== host)) return null;
    return { env: { ...env, MAHAVIRAA_RESULTS_PUBLICATION: publication }, localPreview: true };
  } catch { return null; }
}
