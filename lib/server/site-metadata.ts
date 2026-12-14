import 'server-only';
import { headers } from 'next/headers';
import { indexableOrigin } from './site-indexing.mjs';

export async function publicSiteOrigin() {
  return indexableOrigin(process.env, (await headers()).get('host'));
}
