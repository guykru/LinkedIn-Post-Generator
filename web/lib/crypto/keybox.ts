// Verschlüsselt den KI-Schlüssel einer Firma für die Datenbank. AES-256-GCM.
// Format: v1.<iv base64>.<tag base64>.<daten base64>
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

function schluesselAus(secret: string): Buffer {
  const key = Buffer.from(secret ?? '', 'base64');
  if (key.length !== 32) throw new Error('KEY_ENCRYPTION_SECRET muss 32 Byte in base64 sein.');
  return key;
}

export function verschluesseln(klartext: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', schluesselAus(secret), iv);
  const daten = Buffer.concat([cipher.update(klartext, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), daten.toString('base64')].join('.');
}

export function entschluesseln(chiffre: string, secret: string): string {
  const teile = chiffre.split('.');
  if (teile.length !== 4 || teile[0] !== 'v1') throw new Error('Chiffre hat ein unbekanntes Format.');
  const [iv, tag, daten] = teile.slice(1).map((t) => Buffer.from(t, 'base64'));
  if (iv.length !== 12 || tag.length !== 16) throw new Error('Chiffre hat ein unbekanntes Format.');
  const decipher = createDecipheriv('aes-256-gcm', schluesselAus(secret), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(daten), decipher.final()]).toString('utf8');
}
