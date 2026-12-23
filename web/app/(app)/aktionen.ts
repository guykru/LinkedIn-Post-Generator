'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getMitgliedschaft, getUser, supabaseAufServer } from '@/lib/supabase/server';
import { BILDZEILE_MAX, IDEE_MAX, SAEULEN, clip, linkedinPostId, mitNeuemHook, nachHookWechsel, hookVon, normEinstellungen, ohneEszett, zahlenZuordnen, type Folie, type Variante, type Zahlen } from '@/lib/post-logic';
import { heuteZuerich } from '@/lib/entwurf-kurz';

export type Meldung = { fehler: string | null; ok?: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function firmaAnlegen(_vorher: Meldung, daten: FormData): Promise<Meldung> {
  const name = String(daten.get('name') ?? '').trim().slice(0, 120);
  if (!name) return { fehler: 'Gib den Namen deiner Firma ein.' };
  const db = await supabaseAufServer();
  const { error } = await db.rpc('firma_anlegen', { name });
  if (error) return { fehler: 'Die Firma konnte nicht angelegt werden. Versuche es noch einmal.' };
  redirect('/');
}

export async function abmelden() {
  const db = await supabaseAufServer();
  await db.auth.signOut();
  redirect('/anmelden');
}

export async function entwurfLoeschen(daten: FormData) {
  const id = String(daten.get('id') ?? '');
  if (!UUID.test(id)) return;
  const db = await supabaseAufServer();
  await db.from('entwuerfe').delete().eq('id', id);
  revalidatePath('/entwuerfe');
}

/** Ändert nur die genannten Felder einer Variante. So überschreiben sich zwei Fenster mit demselben Entwurf nicht. */
async function varianteAendern(id: string, nr: number, setzen: Partial<Variante>): Promise<boolean> {
  const db = await supabaseAufServer();
  const { data, error } = await db.rpc('variante_aendern', { p_entwurf: id, p_nr: nr, p_setzen: setzen });
  return !error && data === true;
}

export async function bildzeileSpeichern(id: string, nr: number, zeile: string): Promise<void> {
  if (!UUID.test(id) || ![0, 1, 2].includes(nr)) return;
  await varianteAendern(id, nr, { bildzeile: ohneEszett(String(zeile)).slice(0, BILDZEILE_MAX) });
}

export async function profilSpeichern(_vorher: Meldung, daten: FormData): Promise<Meldung> {
  const user = await getUser();
  const m = await getMitgliedschaft();
  if (!user || !m) return { fehler: 'Du bist nicht mehr angemeldet.' };
  const db = await supabaseAufServer();
  const feld = (n: string) => ohneEszett(clip(String(daten.get(n) ?? '')));
  if (m.rolle === 'verwalter') {
    const { error } = await db.from('firmenprofile').update({ was: feld('was'), wen: feld('wen'), tabu: feld('tabu') }).eq('firma_id', m.firmaId);
    if (error) return { fehler: 'Das Firmenprofil konnte nicht gespeichert werden.' };
  }
  const { error } = await db.from('personen').upsert({ user_id: user.id, stil: feld('stil') }, { onConflict: 'user_id' });
  if (error) return { fehler: 'Deine Stilvorlage konnte nicht gespeichert werden.' };
  revalidatePath('/profil');
  return { fehler: null, ok: 'Profil gespeichert.' };
}

export async function einladen(_vorher: Meldung, daten: FormData): Promise<Meldung> {
  const m = await getMitgliedschaft();
  if (!m || m.rolle !== 'verwalter') return { fehler: 'Das dürfen nur Verwalter.' };
  const email = String(daten.get('email') ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return { fehler: 'Das ist keine gültige E-Mail-Adresse.' };
  const rolle = daten.get('rolle') === 'verwalter' ? 'verwalter' : 'mitglied';
  const db = await supabaseAufServer();
  const { error } = await db.from('einladungen').insert({ firma_id: m.firmaId, email, rolle });
  if (error) return { fehler: 'Die Einladung konnte nicht angelegt werden. Vielleicht ist die Person schon eingeladen.' };
  revalidatePath('/einstellungen');
  return { fehler: null, ok: `${email} ist eingeladen. Die Person meldet sich mit dieser Adresse an und gehört dann zu eurer Firma.` };
}

export async function einladungLoeschen(daten: FormData) {
  const id = String(daten.get('id') ?? '');
  if (!UUID.test(id)) return;
  const db = await supabaseAufServer();
  await db.from('einladungen').delete().eq('id', id);
  revalidatePath('/einstellungen');
}

export async function firmaVerlassen(): Promise<Meldung> {
  const db = await supabaseAufServer();
  const { error } = await db.rpc('firma_verlassen');
  if (error) return { fehler: 'Das hat nicht geklappt. Der letzte Verwalter kann die Firma nicht verlassen.' };
  redirect('/');
}

/** Schreibvorgaben der Firma. Nur Verwalter. Jeder Wert wird geprüft, Unbekanntes fällt weg. */
/** Löscht das eigene Konto samt Entwürfen. Wer allein in der Firma ist, löscht die Firma mit. */
export async function kontoLoeschen(_vorher: Meldung, daten: FormData): Promise<Meldung> {
  if (String(daten.get('bestaetigung') ?? '').trim().toUpperCase() !== 'LÖSCHEN') return { fehler: 'Schreib LÖSCHEN ins Feld, wenn du dein Konto wirklich löschen willst.' };
  const db = await supabaseAufServer();
  const { error } = await db.rpc('konto_loeschen');
  if (error) {
    return { fehler: /letzte Verwalter/.test(error.message)
      ? 'Du bist der letzte Verwalter eurer Firma. Mach zuerst eine andere Person zum Verwalter, dann kannst du dein Konto löschen.'
      : 'Das hat nicht geklappt. Versuche es noch einmal.' };
  }
  await db.auth.signOut();
  redirect('/anmelden?geloescht=1');
}

export async function einstellungenSpeichern(werte: Record<string, unknown>): Promise<Meldung> {
  const m = await getMitgliedschaft();
  if (!m || m.rolle !== 'verwalter') return { fehler: 'Das dürfen nur Verwalter.' };
  const einstellungen = ohneEszett(normEinstellungen(werte));
  const db = await supabaseAufServer();
  const { error } = await db.from('firmenprofile').update({ einstellungen }).eq('firma_id', m.firmaId);
  if (error) return { fehler: 'Die Einstellungen konnten nicht gespeichert werden.' };
  revalidatePath('/einstellungen');
  return { fehler: null, ok: 'Gespeichert. Die Vorgaben gelten ab dem nächsten Post für alle in eurer Firma.' };
}

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/** Plant einen eigenen Entwurf auf einen Tag oder nimmt den Termin weg (null). */
export async function entwurfPlanen(id: string, datum: string | null): Promise<void> {
  if (!UUID.test(id) || (datum !== null && !DATUM.test(datum))) return;
  const db = await supabaseAufServer();
  await db.from('entwuerfe').update({ geplant: datum }).eq('id', id);
  revalidatePath('/kalender'); revalidatePath('/entwuerfe');
}

export async function entwurfGepostet(id: string): Promise<void> {
  if (!UUID.test(id)) return;
  const db = await supabaseAufServer();
  await db.from('entwuerfe').update({ gepostet: true }).eq('id', id);
  revalidatePath('/kalender'); revalidatePath('/entwuerfe');
}

/** Wie der Post lief. Nur ganze Zahlen ab 0, die Variante 0 bis 2. Markiert den Entwurf als gepostet. */
export async function ergebnisSpeichern(id: string, werte: { variante: unknown; reaktionen: unknown; kommentare: unknown; aufrufe: unknown; interaktionen?: unknown; link?: unknown }): Promise<Meldung> {
  if (!UUID.test(id)) return { fehler: 'Diesen Entwurf gibt es nicht.' };
  const zahl = (v: unknown) => Math.min(10_000_000, Math.max(0, Math.round(Number(v)) || 0));
  const variante = [0, 1, 2].includes(Number(werte.variante)) ? Number(werte.variante) : 0;
  const link = typeof werte.link === 'string' ? werte.link.trim() : '';
  if (link && !linkedinPostId(link)) return { fehler: 'Das ist kein Link zu einem LinkedIn-Post.' };
  const ergebnis = { variante, reaktionen: zahl(werte.reaktionen), kommentare: zahl(werte.kommentare), aufrufe: zahl(werte.aufrufe), ...(zahl(werte.interaktionen) ? { interaktionen: zahl(werte.interaktionen) } : {}) };
  const db = await supabaseAufServer();
  const { error } = await db.from('entwuerfe').update({ ergebnis, gepostet: true, linkedin_url: link || null }).eq('id', id);
  if (error) return { fehler: 'Das Ergebnis konnte nicht gespeichert werden.' };
  revalidatePath('/entwuerfe');
  return { fehler: null, ok: 'Ergebnis gespeichert. Neue Posts orientieren sich an den Posts, die am besten gelaufen sind.' };
}

/** Ersetzt die erste Zeile durch einen Vorschlag aus dem Hook-Check und übernimmt dessen Note. */
export async function hookUebernehmen(id: string, nr: number, vorschlag: string): Promise<Variante | null> {
  if (!UUID.test(id) || ![0, 1, 2].includes(nr)) return null;
  const db = await supabaseAufServer();
  const { data } = await db.from('entwuerfe').select('varianten').eq('id', id).maybeSingle();
  const varianten = data?.varianten as Variante[] | undefined;
  const v = varianten?.[nr];
  if (!varianten || !v || !v.hook?.vorschlaege.some((x) => x.text === vorschlag)) return null;
  const neu: Variante = { ...v, hook: nachHookWechsel(v.hook, vorschlag, hookVon(v.text)), text: mitNeuemHook(v.text, vorschlag) };
  return (await varianteAendern(id, nr, { hook: neu.hook, text: neu.text })) ? neu : null;
}

/** Speichert von Hand angepasste Folien. */
export async function folienSpeichern(id: string, nr: number, folien: Folie[]): Promise<void> {
  if (!UUID.test(id) || ![0, 1, 2].includes(nr) || !Array.isArray(folien)) return;
  const sauber = folien.slice(0, 8).map((f) => ({ titel: ohneEszett(String(f?.titel ?? '')).slice(0, 70), text: ohneEszett(String(f?.text ?? '')).slice(0, 260) }));
  const db = await supabaseAufServer();
  const { data } = await db.from('entwuerfe').select('varianten').eq('id', id).maybeSingle();
  const varianten = data?.varianten as Variante[] | undefined;
  if (!varianten?.[nr]?.folien) return;
  await varianteAendern(id, nr, { folien: sauber });
}

// ---------- Ideen-Box ----------
export async function ideeAnlegen(text: string): Promise<Meldung> {
  const m = await getMitgliedschaft();
  if (!m) return { fehler: 'Du bist nicht mehr angemeldet.' };
  const t = ohneEszett(String(text ?? '')).replace(/\r/g, '').trim().slice(0, IDEE_MAX);
  if (!t) return { fehler: 'Schreib die Idee zuerst ins Feld, ein Satz reicht.' };
  const db = await supabaseAufServer();
  const { error } = await db.from('ideen').insert({ firma_id: m.firmaId, text: t });
  if (error) return { fehler: /200/.test(error.message) ? 'Die Ideen-Box ist voll (200 Ideen). Lösch zuerst ein paar alte.' : 'Die Idee konnte nicht gespeichert werden.' };
  revalidatePath('/ideen'); revalidatePath('/');
  return { fehler: null, ok: 'Idee festgehalten. Beim nächsten Post schlägt die App sie dir vor.' };
}

export async function ideeLoeschen(daten: FormData) {
  const id = String(daten.get('id') ?? '');
  if (!UUID.test(id)) return;
  const db = await supabaseAufServer();
  await db.from('ideen').delete().eq('id', id);
  revalidatePath('/ideen'); revalidatePath('/');
}

export async function ideeVerwenden(id: string): Promise<void> {
  if (!UUID.test(id)) return;
  const db = await supabaseAufServer();
  await db.from('ideen').update({ verwendet: heuteZuerich() }).eq('id', id).is('verwendet', null);
  revalidatePath('/ideen');
}

// ---------- Themensäule, Link zum Post, Zahlen von LinkedIn ----------
export async function saeuleSpeichern(id: string, saeule: string): Promise<void> {
  if (!UUID.test(id) || !(SAEULEN as string[]).includes(saeule)) return;
  const db = await supabaseAufServer();
  await db.from('entwuerfe').update({ saeule }).eq('id', id);
  revalidatePath('/kalender'); revalidatePath('/entwuerfe');
}

/** Link zum geposteten Post. Wer ihn einträgt, hat gepostet. Leer nimmt den Link weg. */
export async function linkSpeichern(id: string, link: string): Promise<Meldung> {
  if (!UUID.test(id)) return { fehler: 'Diesen Entwurf gibt es nicht.' };
  const url = String(link ?? '').trim();
  if (url && !linkedinPostId(url)) return { fehler: 'Das ist kein Link zu einem LinkedIn-Post. Kopiere ihn auf LinkedIn über «…» beim Post und «Link zum Beitrag kopieren».' };
  const db = await supabaseAufServer();
  const { error } = await db.from('entwuerfe').update(url ? { linkedin_url: url, gepostet: true } : { linkedin_url: null }).eq('id', id);
  if (error) return { fehler: 'Der Link konnte nicht gespeichert werden.' };
  revalidatePath('/entwuerfe'); revalidatePath('/kalender');
  return { fehler: null, ok: url ? 'Link gespeichert, der Entwurf gilt als gepostet.' : 'Link entfernt.' };
}

/** Ordnet die Zahlen aus dem Export von LinkedIn den eigenen Entwürfen zu und speichert sie. */
export async function zahlenSpeichern(zahlen: Zahlen[]): Promise<Meldung> {
  if (!Array.isArray(zahlen) || zahlen.length > 500) return { fehler: 'Die Datei enthält zu viele Posts.' };
  const zahl = (v: unknown) => Math.min(100_000_000, Math.max(0, Math.round(Number(v)) || 0));
  const sauber: Zahlen[] = zahlen.map((z) => ({ id: String(z?.id ?? ''), url: String(z?.url ?? ''), datum: /^\d{4}-\d{2}-\d{2}$/.test(String(z?.datum)) ? String(z.datum) : '', interaktionen: zahl(z?.interaktionen), impressionen: zahl(z?.impressionen) }))
    .filter((z) => linkedinPostId(z.url) === z.id && z.id);
  const db = await supabaseAufServer();
  const { data, error } = await db.from('entwuerfe').select('id, varianten, linkedin_url, gepostet, geplant, ergebnis').order('erstellt', { ascending: false }).limit(500);
  if (error) return { fehler: 'Die Entwürfe liessen sich nicht laden.' };
  const liste = (data ?? []).map((d) => ({ ...d, linkedinUrl: d.linkedin_url as string | null }));
  const { zugeordnet, offen } = zahlenZuordnen(liste, sauber);
  for (const d of zugeordnet) {
    await db.from('entwuerfe').update({ ergebnis: d.ergebnis, gepostet: true, linkedin_url: d.linkedinUrl }).eq('id', d.id);
  }
  revalidatePath('/entwuerfe');
  const teil = zugeordnet.length ? (zugeordnet.length === 1 ? 'Ein Post hat' : `${zugeordnet.length} Posts haben`) + ' jetzt Zahlen von LinkedIn.' : 'Kein Post liess sich zuordnen.';
  return { fehler: null, ok: teil + (offen ? ` ${offen} aus der Datei ohne passenden Entwurf: Trag beim Entwurf unter «Wie lief er?» den Link zum Post ein, dann klappt es beim nächsten Mal.` : '') };
}
