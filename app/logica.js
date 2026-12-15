// Cálculos ganaderos: categorías, estado reproductivo, pendientes e indicadores.
import { S } from './datos.js';
import { hoy, dias, sumarDias, fmt, faltan } from './fechas.js';

/** Días de gestación usados para la fecha probable de parto (ajustable en Fincas y ajustes). */
export const gestacion = () => Number(S.config?.diasGestacion) || 291;
export const CATEGORIAS = ['Vaca', 'Novilla de vientre', 'Novilla de levante', 'Ternera', 'Ternero', 'Macho destetado', 'Toro'];
const PLURALES = { 'Vaca': 'vacas', 'Novilla de vientre': 'novillas de vientre', 'Novilla de levante': 'novillas de levante', 'Ternera': 'terneras', 'Ternero': 'terneros', 'Macho destetado': 'machos destetados', 'Toro': 'toros' };
export const cuantos = (n, cat) => `${n} ${n === 1 ? cat.toLowerCase() : PLURALES[cat] || cat.toLowerCase()}`;
export const ESTADOS ={ activo: 'Activo', vendido: 'Vendido', muerto: 'Muerto' };

/* ---------- caché: se borra cada vez que cambian los datos o el día ---------- */
let llaveCache = '';
const cache = new Map();
function memo(tipo, id, fn) {
  const llave = S.version + '|' + hoy();
  if (llave !== llaveCache) { cache.clear(); llaveCache = llave; }
  const k = tipo + ':' + id;
  if (!cache.has(k)) cache.set(k, fn());
  return cache.get(k);
}

/* ---------- básicos ---------- */
export const lista = () => [...S.animales.values()];
export const evs = id => S.porAnimal.get(id) || [];

export function ultimo(id, tipo, pred) {
  const l = evs(id);
  for (let i = l.length - 1; i >= 0; i--) {
    if (l[i].tipo === tipo && (!pred || pred(l[i]))) return l[i];
  }
  return null;
}

export function porNumero(a, b) {
  if (!a.numero && !b.numero) return (a.fechaNac || '').localeCompare(b.fechaNac || '');
  if (!a.numero) return 1;
  if (!b.numero) return -1;
  return a.numero.localeCompare(b.numero, 'es', { numeric: true, sensitivity: 'base' });
}

export function edadMeses(a, ref = hoy()) {
  return a.fechaNac ? Math.max(0, dias(a.fechaNac, ref) / 30.44) : null;
}

export function textoEdad(a) {
  const m = edadMeses(a);
  if (m == null) return 'edad desconocida';
  if (m < 1) { const d = Math.round(m * 30.44); return `${d} día${d === 1 ? '' : 's'}`; }
  if (m < 24) { const n = Math.floor(m); return `${n} mes${n === 1 ? '' : 'es'}`; }
  const an = Math.floor(m / 12), r = Math.floor(m % 12);
  return `${an} años${r ? ` ${r} m` : ''}`;
}

export function nombreFinca(id) {
  return S.config.fincas.find(f => f.id === id)?.nombre || 'Sin finca';
}

export function fincaDe(a) {
  const t = ultimo(a.id, 'traslado');
  return t ? t.datos.aFinca : a.fincaId;
}

export function estadoDe(a) {
  if (ultimo(a.id, 'muerte')) return 'muerto';
  if (ultimo(a.id, 'venta')) return 'vendido';
  return 'activo';
}
export const activo = a => estadoDe(a) === 'activo';

export function destetado(a) {
  if (ultimo(a.id, 'destete')) return true;
  const m = edadMeses(a);
  return m == null || m >= S.config.edadDesteteMeses + 2;
}

export const partos = a => evs(a.id).filter(e => e.tipo === 'parto');
export const totalPartos = a => partos(a).length + (Number(a.partosPrevios) || 0);

export function categoria(a) {
  return memo('cat', a.id, () => {
    const m = edadMeses(a);
    if (a.sexo === 'H') {
      if (totalPartos(a) > 0) return 'Vaca';
      if (!destetado(a)) return 'Ternera';
      if (m != null && m < S.config.edadServicioMeses) return 'Novilla de levante';
      return 'Novilla de vientre';
    }
    if (a.esReproductor) return 'Toro';
    if (!destetado(a)) return 'Ternero';
    return 'Macho destetado';
  });
}

/** Número de vientre (arete amarillo). Solo las hembras lo tienen. */
export const chapeta = a => (a?.sexo === 'H' && a.chapeta ? String(a.chapeta) : '');

/** Texto corto para identificar al animal: "#1045 · V23 Paloma" (V = número de vientre). */
export function etiqueta(a) {
  if (!a) return '—';
  const v = chapeta(a);
  const partes = [];
  if (a.numero) partes.push('#' + a.numero);
  if (v) partes.push('V' + v);
  if (partes.length) return partes.join(' · ') + (a.nombre ? ' ' + a.nombre : '');
  if (a.nombre) return a.nombre;
  const m = S.animales.get(a.madreId);
  return `Cría${m?.numero ? ' de #' + m.numero : ''} (sin número)`;
}

/** ¿El texto buscado coincide con el consecutivo, la chapeta (acepta "v23") o el nombre? */
export function coincide(a, q) {
  if (!q) return true;
  const t = q.toLowerCase().trim();
  const v = chapeta(a).toLowerCase();
  return (a.numero || '').toLowerCase().includes(t)
    || (v && (v.includes(t) || ('v' + v).includes(t.replace(/\s+/g, ''))))
    || (a.nombre || '').toLowerCase().includes(t);
}

/** Siguiente número consecutivo histórico (el mayor número usado + 1, contando vendidos y muertos). */
export function siguienteConsecutivo() {
  let max = 0;
  for (const a of S.animales.values()) {
    const n = Number(String(a.numero || '').replace(/\D/g, ''));
    if (/^\d+$/.test(String(a.numero || '').trim()) && n > max) max = n;
  }
  return String(max + 1);
}

/** Otro animal que ya usa ese consecutivo (en toda la historia) o esa chapeta (entre las hembras activas). */
export function numeroRepetido(numero, excluirId) {
  if (!numero) return null;
  return lista().find(x => x.id !== excluirId && String(x.numero || '') === String(numero)) || null;
}
export function chapetaRepetida(ch, excluirId) {
  if (!ch) return null;
  return lista().find(x => x.id !== excluirId && x.sexo === 'H' && String(x.chapeta || '') === String(ch) && activo(x)) || null;
}

export function refPadre(tipo, id) {
  if (!tipo || !id) return null;
  if (tipo === 'toro') {
    const t = S.animales.get(id);
    return t ? { tipo, id, nombre: etiqueta(t), animal: t } : null;
  }
  const p = S.pajillas.get(id);
  return p ? { tipo, id, nombre: `${p.nombre} (IATF)`, pajilla: p } : null;
}
export const padreDe = a => refPadre(a.padreTipo, a.padreId);

export function hijos(a) {
  return lista()
    .filter(x => x.madreId === a.id || (x.padreTipo === 'toro' && x.padreId === a.id))
    .sort((x, y) => (y.fechaNac || '').localeCompare(x.fechaNac || ''));
}

export function hijosDePajilla(pid) {
  return lista()
    .filter(x => x.padreTipo === 'pajilla' && x.padreId === pid)
    .sort((x, y) => (y.fechaNac || '').localeCompare(x.fechaNac || ''));
}

export function ultimoPeso(a) {
  const l = evs(a.id);
  for (let i = l.length - 1; i >= 0; i--) {
    const e = l[i];
    if (['pesaje', 'destete', 'venta'].includes(e.tipo) && Number(e.datos?.peso)) return { peso: Number(e.datos.peso), fecha: e.fecha };
  }
  return a.pesoNac ? { peso: Number(a.pesoNac), fecha: a.fechaNac } : null;
}

export function toroDeFinca(fincaId) {
  return lista().find(t => t.sexo === 'M' && t.esReproductor && activo(t) && fincaDe(t) === fincaId) || null;
}

/** ¿Servir esta hembra con este toro sería consanguíneo? (toro padre, hijo o hermano de padre) */
export function consanguineo(hembra, toroId) {
  const t = S.animales.get(toroId);
  if (!t) return false;
  if (hembra.padreTipo === 'toro' && hembra.padreId === toroId) return true;
  if (t.madreId && t.madreId === hembra.id) return true;
  if (t.madreId && t.madreId === hembra.madreId) return true;
  return false;
}

/* ---------- reproducción ---------- */
export function repro(a) {
  if (a.sexo !== 'H') return null;
  return memo('rep', a.id, () => {
    const l = evs(a.id);
    let corte = null, ultParto = null;
    for (const e of l) {
      if (e.tipo === 'parto' || e.tipo === 'aborto') corte = e.fecha;
      if (e.tipo === 'parto') ultParto = e;
    }
    const despues = l.filter(e => !corte || e.fecha > corte);
    const servicios = despues.filter(e => e.tipo === 'servicio');
    const palps = despues.filter(e => e.tipo === 'palpacion');
    const ultServ = servicios.at(-1) || null;
    const ultPalp = palps.at(-1) || null;
    const H = hoy();
    const r = {
      estado: 'Sin datos', prenada: false, fpp: null, padre: null, ultServ, ultPalp, ultParto,
      corte, diasAbierta: corte ? dias(corte, H) : null, diasServida: null, mesesGestacion: null,
    };

    if (ultPalp && ultPalp.datos.resultado === 'prenada' && !(ultServ && ultServ.fecha > ultPalp.fecha)) {
      r.prenada = true;
      r.estado = 'Preñada';
      r.diasAbierta = null;
      const servAntes = servicios.filter(s => s.fecha <= ultPalp.fecha).at(-1);
      if (Number(ultPalp.datos.meses)) r.fpp = sumarDias(ultPalp.fecha, Math.round(gestacion() - Number(ultPalp.datos.meses) * 30.44));
      else if (servAntes) r.fpp = sumarDias(servAntes.fecha, gestacion());
      r.padre = refPadre(ultPalp.datos.padreTipo, ultPalp.datos.padreId)
        || (servAntes ? refPadre(servAntes.datos.padreTipo, servAntes.datos.padreId) : null);
      if (r.fpp) r.mesesGestacion = Math.max(0, (gestacion() - dias(H, r.fpp)) / 30.44);
    } else if (ultServ && (!ultPalp || ultServ.fecha > ultPalp.fecha)) {
      r.estado = 'Servida';
      r.diasServida = dias(ultServ.fecha, H);
      r.padre = refPadre(ultServ.datos.padreTipo, ultServ.datos.padreId);
    } else if (ultPalp && ultPalp.datos.resultado === 'vacia') {
      r.estado = 'Vacía';
    } else if (ultParto && corte === ultParto.fecha && dias(corte, H) <= 60) {
      r.estado = 'Recién parida';
    } else if (totalPartos(a) === 0) {
      r.estado = 'Sin servicio';
    }
    return r;
  });
}

export function iepPropio(a) {
  const ps = partos(a).map(e => e.fecha);
  if (ps.length < 2) return null;
  let s = 0;
  for (let i = 1; i < ps.length; i++) s += dias(ps[i - 1], ps[i]);
  return s / (ps.length - 1);
}

/* ---------- pendientes para la visita ---------- */
const esBrucelosis = e => /brucel|rb ?51|cepa ?19/i.test(e.datos?.producto || '');
const esAftosa = e => /aftosa/i.test(e.datos?.producto || '');

export function pendientes() {
  return memo('pend', 'todos', () => {
    const c = S.config, H = hoy();
    const act = lista().filter(activo);
    const mat = c.fincas.filter(f => f.maternidad).map(f => f.id);
    const G = [];
    const add = (g, items) => { if (items.length) G.push({ ...g, items }); };
    const rep = act.filter(a => a.sexo === 'H').map(a => ({ a, r: repro(a), cat: categoria(a), m: edadMeses(a) }));
    const porFpp = (x, y) => x.r.fpp.localeCompare(y.r.fpp);

    if (mat.length) {
      add({
        id: 'maternidad', ico: '🚚', nivel: 'alta', titulo: `Pasar a ${nombreFinca(mat[0])}`,
        ayuda: `Vacas preñadas que paren en los próximos ${c.diasAntesParto} días y todavía no están en la finca de maternidad.`,
        accion: { texto: `Registrar traslado a ${nombreFinca(mat[0])}`, tipo: 'traslado', datos: { aFinca: mat[0] } },
      }, rep.filter(x => x.r.prenada && x.r.fpp && dias(H, x.r.fpp) <= c.diasAntesParto && !mat.includes(fincaDe(x.a)))
        .sort(porFpp).map(x => ({ a: x.a, detalle: `Parto probable ${fmt(x.r.fpp)} (${faltan(x.r.fpp)})` })));
    }

    add({
      id: 'atrasados', ico: '❗', nivel: 'alta', titulo: 'Partos atrasados',
      ayuda: 'Según la fecha probable ya deberían haber parido. Registre el parto, el aborto o corrija la palpación.',
    }, rep.filter(x => x.r.prenada && x.r.fpp && dias(x.r.fpp, H) > 15).sort(porFpp)
      .map(x => ({ a: x.a, detalle: `Fecha probable ${fmt(x.r.fpp)} (${faltan(x.r.fpp)})` })));

    add({
      id: 'brucelosis', ico: '💉', nivel: 'alta', titulo: 'Vacunar contra brucelosis',
      ayuda: `Terneras de ${c.brucelosisMin} a ${c.brucelosisMax} meses sin vacuna de brucelosis registrada (vacunación obligatoria del ICA).`,
      accion: { texto: 'Registrar vacunación de brucelosis', tipo: 'vacuna', datos: { producto: 'Brucelosis (RB51)' } },
    }, rep.filter(x => x.m != null && x.m >= c.brucelosisMin && x.m < c.brucelosisMax + 1 && !ultimo(x.a.id, 'vacuna', esBrucelosis))
      .sort((x, y) => y.m - x.m)
      .map(x => ({ a: x.a, detalle: `${Math.floor(x.m)} meses${x.m >= c.brucelosisMax ? ' · ¡está por pasarse de la edad!' : ''}` })));

    add({
      id: 'palpar', ico: '🔍', nivel: 'alta', titulo: 'Para palpar',
      ayuda: `Servidas hace ${c.diasPalpar} días o más sin palpación después del servicio.`,
      accion: { texto: 'Registrar palpaciones', tipo: 'palpacion' },
    }, rep.filter(x => x.r.estado === 'Servida' && x.r.diasServida >= c.diasPalpar)
      .map(x => ({ a: x.a, detalle: `Servida el ${fmt(x.r.ultServ.fecha)} (hace ${x.r.diasServida} días)` })));

    add({
      id: 'destete', ico: '🌱', nivel: 'alta', titulo: 'Para destetar',
      ayuda: `Crías con ${c.edadDesteteMeses} meses o más sin destete registrado.`,
      accion: { texto: 'Registrar destetes', tipo: 'destete' },
    }, act.filter(a => !destetado(a) && (edadMeses(a) ?? 0) >= c.edadDesteteMeses)
      .map(a => ({ a, detalle: `${textoEdad(a)}` })));

    add({
      id: 'consanguinidad', ico: '🧬', nivel: 'alta', titulo: 'Riesgo de consanguinidad',
      ayuda: 'Hembras de 12 meses o más que están en la misma finca que su padre. Páselas a otra finca o sírvalas por IATF.',
      accion: { texto: 'Registrar traslado', tipo: 'traslado' },
    }, rep.filter(x => {
      if ((x.m ?? 0) < 12 || x.a.padreTipo !== 'toro') return false;
      const t = S.animales.get(x.a.padreId);
      return t && activo(t) && fincaDe(t) === fincaDe(x.a);
    }).map(x => ({ a: x.a, detalle: `Su padre ${etiqueta(S.animales.get(x.a.padreId))} está en ${nombreFinca(fincaDe(x.a))}` })));

    add({
      id: 'partos', ico: '🍼', nivel: 'info', titulo: 'Partos próximos (60 días)',
      ayuda: 'Vacas preñadas con fecha probable de parto cercana.',
    }, rep.filter(x => x.r.prenada && x.r.fpp && dias(H, x.r.fpp) >= -15 && dias(H, x.r.fpp) <= 60).sort(porFpp)
      .map(x => ({ a: x.a, detalle: `${fmt(x.r.fpp)} (${faltan(x.r.fpp)})` })));

    const limiteAftosa = sumarDias(H, -Math.round(c.aftosaMeses * 30.44));
    add({
      id: 'aftosa', ico: '🛡️', nivel: 'media', titulo: 'Sin vacuna de aftosa reciente',
      ayuda: `Animales sin vacuna de aftosa en los últimos ${c.aftosaMeses} meses. Se aplica en los ciclos oficiales del ICA.`,
      accion: { texto: 'Registrar ciclo de aftosa', tipo: 'vacuna', datos: { producto: 'Aftosa' } },
    }, act.filter(a => { const u = ultimo(a.id, 'vacuna', esAftosa); return !u || u.fecha < limiteAftosa; })
      .sort(porNumero)
      .map(a => { const u = ultimo(a.id, 'vacuna', esAftosa); return { a, detalle: u ? `Última: ${fmt(u.fecha)}` : 'Sin registro' }; }));

    add({
      id: 'venta', ico: '💰', nivel: 'media', titulo: 'Machos destetados para vender',
      ayuda: 'Machos ya destetados que siguen en el inventario. Registre la venta desde la hoja de vida.',
    }, act.filter(a => a.sexo === 'M' && !a.esReproductor && destetado(a)).sort(porNumero)
      .map(a => { const p = ultimoPeso(a); return { a, detalle: `${textoEdad(a)}${p ? ` · ${p.peso} kg (${fmt(p.fecha)})` : ''}` }; }));

    add({
      id: 'vacias', ico: '⏳', nivel: 'media', titulo: 'Vacas vacías hace mucho',
      ayuda: `Más de ${c.diasVaciaAlerta} días desde el último parto sin preñez confirmada. Revisar con el veterinario o evaluar descarte.`,
    }, rep.filter(x => x.cat === 'Vaca' && !x.r.prenada && x.r.estado !== 'Servida' && x.r.diasAbierta != null && x.r.diasAbierta > c.diasVaciaAlerta)
      .sort((x, y) => y.r.diasAbierta - x.r.diasAbierta)
      .map(x => ({ a: x.a, detalle: `${x.r.diasAbierta} días desde el último parto` })));

    add({
      id: 'novillas', ico: '🐂', nivel: 'info', titulo: 'Novillas listas para servicio',
      ayuda: `Novillas de ${c.edadServicioMeses} meses o más sin servicio ni preñez registrada.`,
      accion: { texto: 'Registrar servicio / IATF', tipo: 'servicio' },
    }, rep.filter(x => x.cat === 'Novilla de vientre' && !x.r.prenada && x.r.estado !== 'Servida')
      .map(x => ({ a: x.a, detalle: textoEdad(x.a) })));

    add({
      id: 'marcar', ico: '🔥', nivel: 'media', titulo: 'Sin número consecutivo (por marcar)',
      ayuda: 'Animales que todavía no tienen su número consecutivo.',
      accion: { texto: 'Registrar marcación', tipo: 'marcacion', datos: { campo: 'numero' } },
    }, act.filter(a => !a.numero).map(a => ({ a, detalle: textoEdad(a) })));

    add({
      id: 'chapeta', ico: '🟡', nivel: 'media', titulo: 'Vientres sin chapeta',
      ayuda: 'Vacas y novillas de vientre que todavía no tienen su número de vientre (arete amarillo).',
      accion: { texto: 'Registrar chapetas', tipo: 'marcacion', datos: { campo: 'chapeta' } },
    }, rep.filter(x => ['Vaca', 'Novilla de vientre'].includes(x.cat) && !chapeta(x.a)).map(x => ({ a: x.a, detalle: x.cat })));

    return G;
  });
}

/* ---------- indicadores ---------- */
const prom = l => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);

export function peso205(a) {
  const d = ultimo(a.id, 'destete');
  if (!d || !Number(d.datos?.peso) || !a.fechaNac) return null;
  const edad = dias(a.fechaNac, d.fecha);
  if (edad < 120 || edad > 365) return null;
  const pn = Number(a.pesoNac) || 30;
  return pn + ((Number(d.datos.peso) - pn) / edad) * 205;
}

export function estadisticasHijos(hs) {
  const pesoNac = prom(hs.map(a => Number(a.pesoNac)).filter(Boolean));
  const pesoDest = prom(hs.map(a => Number(ultimo(a.id, 'destete')?.datos?.peso)).filter(Boolean));
  const p205 = prom(hs.map(peso205).filter(x => x != null));
  return {
    n: hs.length,
    hembras: hs.filter(a => a.sexo === 'H').length,
    machos: hs.filter(a => a.sexo === 'M').length,
    muertos: hs.filter(a => estadoDe(a) === 'muerto').length,
    pesoNac, pesoDest, p205,
  };
}

export function indicadores() {
  const H = hoy(), hace12 = sumarDias(H, -365);
  const todos = lista(), act = todos.filter(activo);

  const inventario = {};
  for (const a of act) {
    const f = fincaDe(a) || '_sin';
    inventario[f] ||= {};
    const c = categoria(a);
    inventario[f][c] = (inventario[f][c] || 0) + 1;
  }

  const hembrasRepro = act.filter(a => ['Vaca', 'Novilla de vientre'].includes(categoria(a)));
  const prenadas = hembrasRepro.filter(a => repro(a).prenada).length;

  const intervalos = [];
  for (const a of todos) {
    if (a.sexo !== 'H') continue;
    const ps = partos(a).map(e => e.fecha);
    for (let i = 1; i < ps.length; i++) intervalos.push(dias(ps[i - 1], ps[i]));
  }
  const epp = prom(todos.filter(a => a.sexo === 'H' && a.fechaNac && !(Number(a.partosPrevios) > 0) && partos(a).length)
    .map(a => dias(a.fechaNac, partos(a)[0].fecha) / 30.44));

  const partos12 = todos.flatMap(a => partos(a)).filter(e => e.fecha >= hace12);
  const crias12 = todos.filter(a => a.madreId && a.fechaNac && a.fechaNac >= hace12);
  const destetes12 = todos.map(a => ({ a, e: ultimo(a.id, 'destete') })).filter(x => x.e && x.e.fecha >= hace12);
  const ventas12 = todos.map(a => ({ a, e: ultimo(a.id, 'venta') })).filter(x => x.e && x.e.fecha >= hace12);
  const kg = ventas12.reduce((s, x) => s + (Number(x.e.datos.peso) || 0), 0);
  const plata = ventas12.reduce((s, x) => s + (Number(x.e.datos.total) || 0), 0);

  const grupos = new Map();
  for (const a of todos) {
    if (!a.padreTipo || !a.padreId) continue;
    const k = a.padreTipo + ':' + a.padreId;
    if (!grupos.has(k)) grupos.set(k, { ref: refPadre(a.padreTipo, a.padreId), hijos: [] });
    grupos.get(k).hijos.push(a);
  }
  const porPadre = [...grupos.values()].filter(g => g.ref)
    .map(g => ({ ref: g.ref, ...estadisticasHijos(g.hijos) }))
    .sort((x, y) => y.n - x.n);

  return {
    activos: act.length, inventario,
    hembrasRepro: hembrasRepro.length, prenadas,
    pctPrenez: hembrasRepro.length ? Math.round((prenadas / hembrasRepro.length) * 100) : null,
    iep: prom(intervalos), nIntervalos: intervalos.length, epp,
    partos12: partos12.length,
    crias12: crias12.length,
    criasH12: crias12.filter(a => a.sexo === 'H').length,
    criasM12: crias12.filter(a => a.sexo === 'M').length,
    muertas12: crias12.filter(a => estadoDe(a) === 'muerto').length,
    destetes12: destetes12.length,
    pesoDestete12: prom(destetes12.map(x => Number(x.e.datos.peso)).filter(Boolean)),
    ventas12: ventas12.length, kgVendidos: kg, ingresos: plata,
    porPadre,
  };
}
