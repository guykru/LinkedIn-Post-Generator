// Reine Funktionen: Aufträge an die KI bauen und Antworten prüfen. Keine Oberfläche, kein Netz.
// Die Logik selbst steht in logik.js. Das ist dieselbe Datei wie prototype/logic.js, ein Test hält beide gleich.
// Hier stehen nur die Typen dazu.
import * as L from './logik.js';

export interface Profil { was?: string; wen?: string; tabu?: string }
export interface HookVorschlag { text: string; note: number | null }
export interface Hook { note: number; urteil: string; vorschlaege: HookVorschlag[]; uebernommen?: boolean; vorher?: { satz: string; note: number; urteil: string } }
export interface Folie { titel: string; text: string }
export interface Variante { titel: string; text: string; bildzeile: string; hook?: Hook | null; folien?: Folie[] | null }
export interface Thema { rubrik: string; titel: string; warum: string; quelle_titel: string; quelle_url: string | null }
export interface FrageAntwort { frage: string; antwort: string }
export type Ton = 'Fachlich' | 'Lustig' | 'Persönlich' | 'Provokant';
export type Laenge = 'Kurz' | 'Mittel' | 'Lang';
type Roh = Record<string, unknown> | null | undefined;

/** Vorgaben einer Firma für alle Posts. Jeder Wert ist geprüft und hat eine Vorgabe. */
export interface Einstellungen {
  ton: Ton; laenge: Laenge; branche: string;
  emojis: string; hashtagZahl: number; hashtagsFest: string; signatur: string;
  sprache: string; anrede: string; verboten: string; lieblinge: string;
  bildAkzent: string; bildGrund: string; bildLogo: string; bildSchrift: string;
  serien: string; angebote: string; kontaktweg: string; kontaktStichwort: string; kontaktAdresse: string;
  autopilot: 'aus' | 'an';
}
export interface Ergebnis { variante: number; reaktionen: number; kommentare: number; aufrufe: number; interaktionen?: number }
export interface Fund { grund: string; stelle: string }

export const MAX_INPUT: number = L.MAX_INPUT;
export const TOENE = L.TOENE as Ton[];
export const LAENGEN = L.LAENGEN as Laenge[];
export const BRANCHEN: string[] = L.BRANCHEN;
export const EMOJIS: string[] = L.EMOJIS;
export const SPRACHEN: string[] = L.SPRACHEN;
export const ANREDEN: string[] = L.ANREDEN;
export const LOGO_POSITIONEN: string[] = L.LOGO_POSITIONEN;
export const BILD_SCHRIFTEN: string[] = L.BILD_SCHRIFTEN;
export const KONTAKTWEGE: string[] = L.KONTAKTWEGE;
export const ZIELE: string[] = L.ZIELE;
export const BILDZEILE_MAX: number = L.BILDZEILE_MAX;
export const FOLIEN_MAX: number = L.FOLIEN_MAX;
export const GUTE_TAGE: number[] = L.GUTE_TAGE;
export const VORGABE_EINSTELLUNGEN = L.VORGABE_EINSTELLUNGEN as unknown as Readonly<Einstellungen>;

type E = Partial<Einstellungen> | null | undefined;

export const normEinstellungen = L.normEinstellungen as (wert: unknown) => Einstellungen;
export const hashtagListe = L.hashtagListe as (text: unknown) => string[];
export const findeVerbotene = L.findeVerbotene as (text: unknown, verboten: unknown) => string[];
export const abschluss = L.abschluss as (text: string, einstellungen: E) => string;
export const clip = L.clip as (v: unknown) => string;
export const LINKEDIN_MAX: number = L.LINKEDIN_MAX;
/** Zeichen des Posts und wie viele davon über der Grenze von LinkedIn liegen */
export const postLaenge = L.postLaenge as (text: unknown) => { zeichen: number; zuLang: number };
export const safeUrl = L.safeUrl as (u: unknown) => string | null;

export const buildQuestionsPrompt = L.buildQuestionsPrompt as (a: { stichworte: string; ton: string; branche: string; profil?: Profil | null }) => string;
export const parseQuestions = L.parseQuestions as (value: unknown) => string[];

export const serienListe = L.serienListe as (text: unknown) => string[];
export const angebotListe = L.angebotListe as (text: unknown) => string[];
export const naechsteFolge = L.naechsteFolge as (entwuerfe: { serie?: { name: string; nr: number } | null; gepostet?: boolean }[], name: string) => number;
export const kontaktwegOk = (e: Einstellungen): boolean => e.kontaktweg === 'Kommentar-Stichwort' || e.kontaktweg === 'Direktnachricht' || !!e.kontaktAdresse;
export const kontaktStichwort = L.kontaktStichwort as (einstellungen: E) => string;

export interface PostEingabe {
  stichworte?: string; ton: string; laenge: string; branche: string; profil?: Profil | null; stil?: string;
  antworten?: FrageAntwort[]; thema?: Partial<Thema> | null; meinung?: string;
  einstellungen?: E; notiz?: string; serie?: { name: string; nr: number } | null; beispiele?: string[]; ziel?: string; angebot?: string;
}
export const buildPostPrompt = L.buildPostPrompt as (e: PostEingabe) => string;
export const parseVariants = L.parseVariants as (value: unknown) => { varianten: Variante[]; pruefen: string[]; saeule: Saeule };
export const THEMENGEBIETE: string[] = L.THEMENGEBIETE;
export const FOKUS_MAX: number = L.FOKUS_MAX;
export const normFokus = L.normFokus as (text: unknown) => string;
export const buildTopicsPrompt = L.buildTopicsPrompt as (a: { branche: string; heute: string; fokus?: string }) => string;
/** quellen: Adressen aus der Websuche. Ist die Liste da, bleiben nur Themen mit einem Link daraus. */
export const parseTopics = L.parseTopics as (value: unknown, quellen?: string[]) => Thema[];
export const quellenAusAntwort = L.quellenAusAntwort as (content: unknown) => string[];
export const buildRefinePrompt = L.buildRefinePrompt as (a: { text: string; wunsch: string; profil?: Profil | null; einstellungen?: E; stil?: string; angebot?: string | null }) => string;

export const hookVon = L.hookVon as (text: unknown) => string;
export const mitNeuemHook = L.mitNeuemHook as (text: string, hook: string) => string;
export const buildHookPrompt = L.buildHookPrompt as (a: { text: string; profil?: Profil | null; einstellungen?: E; vorher?: Hook['vorher'] | null }) => string;
export const hookVorschlag = L.hookVorschlag as (v: unknown) => HookVorschlag;
export const parseHook = L.parseHook as (value: unknown) => Hook;
export const nachHookWechsel = L.nachHookWechsel as (hook: Hook | null | undefined, text: string, alterSatz?: string) => Hook | null;
export const bessereVorschlaege = L.bessereVorschlaege as (hook: Hook | null | undefined) => HookVorschlag[];

export const buildCarouselPrompt = L.buildCarouselPrompt as (a: { text: string; einstellungen?: E }) => string;
export const parseSlides = L.parseSlides as (value: unknown) => Folie[];
export const baueBilderPdf = L.baueBilderPdf as (seiten: { jpeg: Uint8Array; breite: number; hoehe: number }[]) => Uint8Array;

export const extractJson = L.extractJson as (text: unknown) => unknown;
export const ohneEszett = L.ohneEszett as <T>(value: T) => T;
export const bildzeileOderErsterSatz = L.bildzeileOderErsterSatz as (v: Roh | Variante) => string;
export const wrapText = L.wrapText as (text: unknown, maxWidth: number, measure: (t: string) => number) => string[];
export const schriftfarbeAuf = L.schriftfarbeAuf as (hex: string) => string;

export const findeKiMuster = L.findeKiMuster as (text: unknown) => Fund[];
/** erlaubt: Angaben der Firma (firmenAngaben), die im Post stehen dürfen */
export const findeVertrauliches = L.findeVertrauliches as (text: unknown, erlaubt?: string) => Fund[];
export const vertraulichHinweis = L.vertraulichHinweis as (funde: Fund[], ausNotiz: boolean) => string;
export const firmenAngaben = L.firmenAngaben as (e: Partial<Einstellungen> | null | undefined) => string;

export const istGuterTag = L.istGuterTag as (datum: string) => boolean;
export const naechsteTermine = L.naechsteTermine as (heute: string, belegt: string[], anzahl: number) => string[];
export const kalenderWochen = L.kalenderWochen as (heute: string, wochen: number) => string[][];
export const baueIcs = L.baueIcs as (termine: { id: string; datum: string; titel: string }[], jetzt: Date) => string;

export const buildReplyPrompt = L.buildReplyPrompt as (a: { kommentar: string; post?: string; profil?: Profil | null; einstellungen?: E; angebot?: string }) => string;
export const gueltigerTermin = L.gueltigerTermin as (datum: string, heute: string) => string | null;
export const enthaeltStichwort = L.enthaeltStichwort as (kommentar: string, wort: string) => boolean;
export const parseReplies = L.parseReplies as (value: unknown) => { antworten: { art: string; text: string }[]; nachricht: string };
export const wirkung = L.wirkung as (ergebnis: Partial<Ergebnis> | null | undefined) => number;
export const besteBeispiele = L.besteBeispiele as (entwuerfe: unknown[], wieViele?: number) => string[];
export const linkedinUrl = L.linkedinUrl as (text: unknown) => string;

// ---------- Funktionen vom 23.12.2026 ----------
export type Saeule = 'Fachwissen' | 'Hinter den Kulissen' | 'Persönlich' | 'Angebot';
export const SAEULEN = L.SAEULEN as Saeule[];
export const saeuleVon = L.saeuleVon as (d: { angebot?: string | null; saeule?: string | null } | null | undefined) => Saeule;
export interface Mix { gesamt: number; anzahl: Record<Saeule, number>; hinweise: string[] }
export const themenMix = L.themenMix as (entwuerfe: { geplant?: string | null; gepostet?: boolean; erstellt?: string; angebot?: string | null; saeule?: string | null }[]) => Mix;
export const linkedinPostId = L.linkedinPostId as (url: unknown) => string | null;
export const buildBoostPrompt = L.buildBoostPrompt as (a: { post: string; profil?: Profil | null; einstellungen?: E }) => string;
export const parseBoost = L.parseBoost as (value: unknown) => string[];
export const boostNachricht = L.boostNachricht as (url: string, ideen: string[]) => string;
export const teamsTeilenUrl = L.teamsTeilenUrl as (href: string, text: string) => string;
export const mitDiktat = L.mitDiktat as (alt: string, neu: string) => string;
export interface Idee { id: string; text: string; erstellt: string; verwendet?: string | null }
export const IDEE_MAX: number = L.IDEE_MAX;
export const IDEEN_ANZAHL: number = L.IDEEN_ANZAHL;
/** Gehört der Text noch zur gewählten Idee? */
export const ideePasst = L.ideePasst as (idee: string, text: string) => boolean;
export const offeneIdeen = L.offeneIdeen as <T extends { erstellt: string; verwendet?: string | null }>(ideen: T[]) => T[];
export interface Zahlen { id: string; url: string; datum: string; interaktionen: number; impressionen: number }
export const leseXlsx = L.leseXlsx as (bytes: Uint8Array) => Promise<{ name: string; zeilen: string[][] }[]>;
export const leseCsv = L.leseCsv as (text: string) => string[][];
export const linkedinZahlen = L.linkedinZahlen as (tabellen: string[][][]) => Zahlen[];
export const zahlenZuordnen = L.zahlenZuordnen as <T extends { id: string; varianten: unknown[]; linkedinUrl?: string | null; gepostet?: boolean; geplant?: string | null; ergebnis?: Partial<Ergebnis> | null }>(entwuerfe: T[], zahlen: Zahlen[]) => { zugeordnet: (T & { ergebnis: Ergebnis; linkedinUrl: string })[]; offen: number };
export const fotoAusschnitt = L.fotoAusschnitt as (breite: number, hoehe: number) => { sx: number; sy: number; sw: number; sh: number } | null;
export const wochenStart = L.wochenStart as (heute: string) => string;
export const autopilotQuellen = L.autopilotQuellen as <I extends { erstellt: string; verwendet?: string | null }, T>(ideen: I[], themen: T[], wieViele: number) => ({ idee: I; thema?: undefined } | { thema: T; idee?: undefined })[];
export const baueWochenIcs = L.baueWochenIcs as (heute: string, jetzt: string) => string;
