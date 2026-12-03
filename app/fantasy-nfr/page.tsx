import type { Metadata } from 'next';
import FantasyGame from './fantasy-game';
export const metadata: Metadata = { title: 'Personal NFR Fantasy', description: 'Personal 2026 NFR league.', alternates: { canonical: '/fantasy-nfr' }, robots: { index: false, follow: false, googleBot: { index: false, follow: false } } };
export default function Page() { return <FantasyGame />; }
