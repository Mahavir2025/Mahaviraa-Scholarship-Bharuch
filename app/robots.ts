import type { MetadataRoute } from 'next';
import { publicSiteOrigin } from '../lib/server/site-metadata';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await publicSiteOrigin();
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: origin ? `${origin}/sitemap.xml` : undefined,
  };
}
