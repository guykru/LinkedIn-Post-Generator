'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const PUNKTE: [string, string][] = [['/', 'Neuer Post'], ['/ideen', 'Ideen-Box'], ['/themen', 'Themen der Woche'], ['/entwuerfe', 'Meine Entwürfe'], ['/kalender', 'Kalender'], ['/kommentare', 'Kommentare'], ['/profil', 'Firmenprofil'], ['/einstellungen', 'Einstellungen']];

export function Menu() {
  const pfad = usePathname();
  return (
    <div className="menu">
      {PUNKTE.map(([href, name]) => {
        const aktiv = href === '/' ? pfad === '/' : pfad.startsWith(href);
        return <Link key={href} href={href} aria-current={aktiv ? 'page' : undefined}>{name}</Link>;
      })}
    </div>
  );
}
