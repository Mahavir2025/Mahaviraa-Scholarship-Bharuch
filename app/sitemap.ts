import type { MetadataRoute } from 'next';
import { publicSiteOrigin } from '../lib/server/site-metadata';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await publicSiteOrigin();
  return origin ? [{ url: `${origin}/` }] : [];
}
