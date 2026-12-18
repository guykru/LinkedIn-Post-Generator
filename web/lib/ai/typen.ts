import type { Einstellungen, Ergebnis, Profil, Thema, Variante } from '@/lib/post-logic';

export type Rolle = 'verwalter' | 'mitglied';
export type Fehlercode =
  | 'nicht_angemeldet' | 'keine_firma' | 'verboten' | 'eingabe' | 'nicht_gefunden' | 'ueberarbeitungen_aufgebraucht'
  | 'kein_schluessel' | 'schluessel_ungueltig' | 'monatslimit' | 'limit' | 'tageslimit' | 'zu_lang' | 'abgelehnt' | 'antwort_unlesbar' | 'unbekannt';

export interface Fehlerkoerper { fehler: Fehlercode; meldung: string; link?: string }
export interface Antwort { status: number; body?: unknown; strom?: AsyncIterable<string> }

export interface NeuerEntwurf {
  titel: string; ton: string; varianten: Variante[]; pruefen: string[];
  quelle: { titel: string; url: string | null } | null;
  serie?: { name: string; nr: number } | null; angebot?: string | null; ausNotiz?: boolean;
}
export interface GespeicherterEntwurf extends NeuerEntwurf { id: string; ueberarbeitungen: number; ergebnis?: Ergebnis | null }

/** Was die App aus den eigenen Entwürfen lernt: Folgen der Serien und gepostete Ergebnisse. */
export interface Lernstoff { serie: { name: string; nr: number } | null; ergebnis: Ergebnis | null; varianten: Variante[]; gepostet?: boolean }

/** Alles, was die Abläufe aus der Datenbank brauchen, immer mit den Rechten der angemeldeten Person. */
export interface Daten {
  user(): Promise<{ id: string; email: string } | null>;
  mitgliedschaft(): Promise<{ firmaId: string; rolle: Rolle } | null>;
  chiffre(): Promise<string | null>;
  /** Firmenprofil, Stilvorlage der Person und die geprüften Vorgaben der Firma. */
  profil(firmaId: string): Promise<{ profil: Profil; stil: string; einstellungen: Einstellungen }>;
  buchen(firmaId: string): Promise<{ erlaubt: boolean; posts: number; limit: number; buchung: string | null }>;
  /** Nimmt genau diese Buchung zurück, solange aus ihr kein Entwurf entstanden ist. */
  zuruecknehmen(buchung: string): Promise<void>;
  /** Speichert den Entwurf und löst dabei die Buchung ein. */
  entwurfSpeichern(e: NeuerEntwurf, buchung: string): Promise<string>;
  entwurfLaden(id: string): Promise<GespeicherterEntwurf | null>;
  /** Die eigenen Entwürfe, neueste zuerst, höchstens 200. */
  lernstoff(): Promise<Lernstoff[]>;
  /** Zählt eine Überarbeitung. false, wenn der Entwurf fehlt oder schon fünf Mal überarbeitet wurde. */
  ueberarbeitungZaehlen(id: string): Promise<boolean>;
  entwurfAktualisieren(id: string, varianten: Variante[]): Promise<void>;
  /** Gespeicherte Themen der eigenen Firma für Branche, Woche und Suchgebiet ('' = alle Gebiete). */
  themenLaden(branche: string, woche: string, fokus: string): Promise<{ themen: unknown; ohne_suche: boolean; signatur?: string | null } | null>;
  themenSpeichern(branche: string, woche: string, fokus: string, themen: Thema[], ohneSuche: boolean, signatur: string): Promise<void>;
  /** Zählt einen Hilfsaufruf gegen das Tageslimit der Person. */
  hilfeBuchen(firmaId: string): Promise<{ erlaubt: boolean; limit: number }>;
  /** Gibt eine gezählte Überarbeitung wieder frei, wenn kein neuer Text gespeichert wurde. */
  ueberarbeitungZuruecknehmen(id: string): Promise<void>;
  schluesselSetzen(chiffre: string, endung: string): Promise<void>;
  schluesselEntfernen(): Promise<void>;
  limitSetzen(limit: number): Promise<void>;
}

export interface Ki {
  text(a: { prompt: string; maxTokens: number; websuche?: boolean }): Promise<string>;
  strom(a: { prompt: string; maxTokens: number }): AsyncIterable<string>;
  /** Kleinster Aufruf, der zeigt, ob der Schlüssel gilt. Wirft sonst. */
  pruefen(): Promise<void>;
}

export interface Umfeld { daten: Daten; ki: (schluessel: string) => Ki; secret: string; heute: Date }
