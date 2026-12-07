// Utilidades de fechas. Las fechas se guardan como texto 'AAAA-MM-DD'.
export function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const hoy = () => iso(new Date());

export function parse(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

/** Días desde a hasta b (b - a). */
export function dias(a, b) {
  return Math.round((parse(b) - parse(a)) / 86400000);
}

export function sumarDias(s, n) {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}

export function fmt(s) {
  if (!s) return '—';
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}

export function faltan(s, ref = hoy()) {
  const n = dias(ref, s);
  if (n === 0) return 'hoy';
  if (n > 0) return `faltan ${n} día${n === 1 ? '' : 's'}`;
  return `hace ${-n} día${n === -1 ? '' : 's'}`;
}
