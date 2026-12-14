export function indexableOrigin(env, requestHost) {
  const configured = env.MAHAVIRAA_PUBLIC_ORIGIN;
  // Treat the serving host as a guard. Canonical URLs always come from the approved configuration.
  if (env.NODE_ENV !== 'production' || env.MAHAVIRAA_INDEX_PUBLIC_SITE !== 'true' || !configured) return null;
  try {
    const url = new URL(configured);
    if (url.protocol !== 'https:' || url.origin !== configured || url.port ||
        !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(url.hostname) ||
        requestHost?.toLowerCase() !== url.host) return null;
    return url.origin;
  } catch {
    return null;
  }
}
