import type { Einstellungen, Ergebnis, Profil, Thema, Variante } from '@/lib/post-logic';
import type { Verbrauch } from './antwort';

export type { Verbrauch };

export type Rolle = 'verwalter' | 'mitglied';
export type Fehlercode =
  | 'nicht_angemeldet' | 'keine_firma' | 'verboten' | 'eingabe' | 'nicht_gefunden' | 'ueberarbeitungen_aufgebraucht'
  | 'kein_schluessel' | 'schluessel_ungueltig' | 'monatslimit' | 'budget' | 'limit' | 'tageslimit' | 'zu_lang' | 'abgelehnt' | 'antwort_unlesbar' | 'unbekannt';

export interface Fehlerkoerper { fehler: Fehlercode; meldung: string; link?: string }
export interface Antwort { status: number; body?: unknown; strom?: AsyncIterable<string> }

export interface NeuerEntwurf {
  titel: string; ton: string; varianten: Variante[]; pruefen: string[];
  quelle: { titel: string; url: string | null } | null;
  serie?: { name: string; nr: number } | null; angebot?: string | null; ausNotiz?: boolean;
  saeule?: string | null; autopilot?: string | null; geplant?: string | null;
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
  /**
   * Ändert nur die genannten Felder einer Variante (und entfernt die genannten). So überschreiben sich zwei
   * gleichzeitige Änderungen am selben Entwurf nicht.
   */
  varianteAendern(id: string, nr: number, setzen: Partial<Variante>, entfernen?: (keyof Variante)[]): Promise<void>;
  /** Gespeicherte Themen der eigenen Firma für Branche, Woche und Suchgebiet ('' = alle Gebiete). */
  themenLaden(branche: string, woche: string, fokus: string): Promise<{ themen: unknown; ohne_suche: boolean; signatur?: string | null } | null>;
  /** Schreibt die Liste. Die Datenbank verlangt das Schloss des Servers, ohne es wird nichts ersetzt. */
  themenSpeichern(branche: string, woche: string, fokus: string, themen: Thema[], ohneSuche: boolean, signatur: string, schloss: string): Promise<void>;
  /** Ist das Monatsbudget der Firma für die KI erreicht? */
  budget(firmaId: string): Promise<{ erreicht: boolean; budget: number }>;
  /** Bucht die geschätzten Kosten eines Aufrufs an die KI auf Firma und Person. */
  kostenBuchen(firmaId: string, verbrauch: Verbrauch, usd: number): Promise<void>;
  /** Zählt einen Hilfsaufruf gegen das Tageslimit der Person. */
  hilfeBuchen(firmaId: string): Promise<{ erlaubt: boolean; limit: number }>;
  /** Gibt eine gezählte Überarbeitung wieder frei, wenn kein neuer Text gespeichert wurde. */
  /** schloss: Nachweis des Servers, ohne ihn nimmt die Datenbank nichts zurück */
  ueberarbeitungZuruecknehmen(id: string, schloss: string): Promise<void>;
  schluesselSetzen(chiffre: string, endung: string, themenSchloss: string): Promise<void>;
  schluesselEntfernen(): Promise<void>;
  limitSetzen(limit: number): Promise<void>;
  kostenrahmenSetzen(budgetUsd: number, hilfenProTag: number): Promise<void>;
  /** Eigene Ideen aus der Ideen-Box, die noch keinen Post ergeben haben. */
  offeneIdeen(): Promise<{ id: string; text: string; erstellt: string; verwendet?: string | null }[]>;
  ideeVerwendet(id: string, tag: string): Promise<void>;
  /** Wie viele eigene Entwürfe der Autopilot in dieser Woche schon geschrieben hat. */
  autopilotEntwuerfe(woche: string): Promise<number>;
  /** Hält fest, dass der Autopilot diese Woche begonnen hat. false, wenn er es schon hatte. */
  autopilotBeginnen(woche: string): Promise<boolean>;
  /** Vergibt höchstens wieViele Themen, die in der Firma noch niemand hat. */
  autopilotThemen(woche: string, themen: Thema[], wieViele: number): Promise<Thema[]>;
  /** Tage, an denen schon ein eigener, noch nicht geposteter Entwurf geplant ist. */
  geplanteTage(): Promise<string[]>;
  boostSpeichern(id: string, ideen: string[]): Promise<void>;
}

/** Wie gründlich Claude nachdenkt. Das Denken zählt zu den Ausgabe-Tokens und damit zu maxTokens. */
export type Stufe = 'low' | 'medium';

/**
 * Zugang zur KI. verbrauch wird laufend ergänzt, auch wenn der Aufruf scheitert oder der Strom abbricht:
 * Auch dann hat er bei Anthropic schon gekostet.
 */
export interface Ki {
  /** quellen bekommt bei der Websuche die Adressen der Suchtreffer. */
  text(a: { prompt: string; maxTokens: number; stufe: Stufe; websuche?: boolean; verbrauch: Verbrauch; quellen?: string[] }): Promise<string>;
  strom(a: { prompt: string; maxTokens: number; stufe: Stufe; verbrauch: Verbrauch }): AsyncIterable<string>;
  /** Kleinster Aufruf, der zeigt, ob der Schlüssel gilt. Wirft sonst. */
  pruefen(): Promise<void>;
}

export interface Umfeld { daten: Daten; ki: (schluessel: string) => Ki; secret: string; heute: Date }
