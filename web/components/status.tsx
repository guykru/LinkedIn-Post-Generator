import Link from 'next/link';
import type { ApiFehler } from '@/lib/api';

export function Status({ laeuft, fehler, hinweis }: { laeuft?: string | null; fehler?: ApiFehler | string | null; hinweis?: string | null }) {
  const f = typeof fehler === 'string' ? { fehler: '', meldung: fehler } : fehler;
  return (
    <div aria-live="polite">
      {laeuft && <p className="busy">{laeuft} …</p>}
      {f && (
        <p className="notice" role="alert">
          {f.meldung}{' '}
          {f.link && <Link href={f.link}>Zu den Einstellungen</Link>}
        </p>
      )}
      {hinweis && <p className="small">{hinweis}</p>}
    </div>
  );
}
