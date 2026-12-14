const driveId = '[A-Za-z0-9_-]{10,128}';
const folderPath = new RegExp(`^/drive/(?:u/\\d+/)?folders/${driveId}/?$`);
const filePath = new RegExp(`^/file/d/${driveId}/(?:view|preview)/?$`);
const formPath = new RegExp(`^/forms/(?:u/\\d+/)?d/(?:e/)?${driveId}/viewform/?$`);
const shortFormPath = new RegExp(`^/${driveId}/?$`);

function httpsUrl(value) {
  if (typeof value !== 'string' || !value.startsWith('https://') || /[\s\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.username || url.password || url.port || url.hash ? null : url;
  } catch {
    return null;
  }
}

function hasAllowedParameters(url, allowed) {
  const seen = new Set();
  for (const [key, value] of url.searchParams) {
    if (seen.has(key) || !Object.hasOwn(allowed, key) || !allowed[key].test(value)) return false;
    seen.add(key);
  }
  return true;
}

const sharing = { usp: /^(?:sharing|drive_link|share_link)$/, resourcekey: /^[A-Za-z0-9_-]{1,256}$/ };

export function resourceDestination(kind, value) {
  const url = httpsUrl(value);
  if (url?.hostname !== 'drive.google.com') return null;
  if (kind === 'drive-folder' && folderPath.test(url.pathname) && hasAllowedParameters(url, sharing)) {
    return { href: url.href, action: 'Open Official Answer Keys' };
  }
  if (kind === 'pdf' && filePath.test(url.pathname) && hasAllowedParameters(url, sharing)) {
    return { href: url.href, action: 'View Answer Key' };
  }
  if (kind === 'pdf' && url.pathname === '/uc' && url.searchParams.get('export') === 'download' &&
    new RegExp(`^${driveId}$`).test(url.searchParams.get('id') ?? '') &&
    hasAllowedParameters(url, { id: /^[A-Za-z0-9_-]+$/, export: /^download$/, resourcekey: sharing.resourcekey })) {
    return { href: url.href, action: 'Download PDF' };
  }
  return null;
}

export function clarificationDestination(value) {
  const url = httpsUrl(value);
  if (!url) return null;
  if (url.hostname === 'forms.gle' && shortFormPath.test(url.pathname) && !url.search) return url.href;
  if (url.hostname === 'docs.google.com' && formPath.test(url.pathname) &&
    hasAllowedParameters(url, { usp: /^(?:sf_link|sharing|publish-editor|pp_url|send_form)$/ })) return url.href;
  return null;
}
