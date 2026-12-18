import type { Metadata, Viewport } from 'next';
import { Schibsted_Grotesk } from 'next/font/google';
import './globals.css';

const schrift = Schibsted_Grotesk({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800', '900'], display: 'swap' });

export const metadata: Metadata = {
  title: 'LinkedIn Post Generator',
  description: 'Aus Stichworten werden LinkedIn-Posts, die nach dir klingen.',
};

export const viewport: Viewport = { themeColor: '#050705' };

// Jede Seite wird pro Anfrage erzeugt, damit Next die Nonce der Content-Security-Policy einsetzen kann (siehe proxy.ts)
export const dynamic = 'force-dynamic';

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="de-CH">
      <body className={schrift.className} style={{ fontFamily: `${schrift.style.fontFamily}, system-ui, sans-serif` }}>
        {children}
      </body>
    </html>
  );
}
