import type { Metadata } from 'next';
import { publicSiteOrigin } from '../lib/server/site-metadata';
import './globals.css';

const title = 'Mahaviraa Scholarship Exam 2027–28 | Mahavir Classes, Bharuch';
const description = 'Find examination information, hall tickets and official answer-key updates for the Mahaviraa Scholarship Exam 2027–28 in Bharuch.';

export async function generateMetadata(): Promise<Metadata> {
  const origin = await publicSiteOrigin();
  const canonical = origin ? `${origin}/` : undefined;
  return {
    title,
    description,
    robots: { index: !!origin, follow: !!origin },
    alternates: canonical ? { canonical } : undefined,
    openGraph: {
      title,
      description,
      siteName: 'Mahavir Classes, Bharuch',
      locale: 'en_IN',
      type: 'website',
      url: canonical,
      images: origin ? [{
        url: `${origin}/mahaviraa-social.jpg`, width: 1200, height: 630,
        alt: 'Mahaviraa Scholarship Exam 2027–28 artwork with three students',
      }] : undefined,
    },
    twitter: canonical ? { card: 'summary_large_image' } : undefined,
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
