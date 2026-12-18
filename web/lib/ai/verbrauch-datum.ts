const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** Der Tag, ab dem das Monatslimit wieder bei null beginnt, zum Beispiel «1. Januar 2027». Gerechnet in Schweizer Zeit. */
export function naechsterMonatsbeginn(heute: Date): string {
  const [jahr, monat] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit' })
    .format(heute).split('-').map(Number);
  return monat === 12 ? `1. Januar ${jahr + 1}` : `1. ${MONATE[monat]} ${jahr}`;
}
