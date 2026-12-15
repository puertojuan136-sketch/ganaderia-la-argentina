import {
  S, cargar, guardarAnimal, guardarEventos, guardarEvento, borrarEvento, borrarAnimal,
  guardarPajilla, borrarPajilla, guardarConfig, agregarFoto, fotosDe, hacerPrincipal, borrarFoto,
  exportar, importar, borrarTodo, borrarEjemplo, uid, meta, guardarMeta, alCambiar,
} from './datos.js';
import * as L from './logica.js';
import { hoy, fmt, dias, faltan } from './fechas.js';
import { cargarEjemplo } from './ejemplo.js';
import * as nube from './nube.js';
import * as carpeta from './carpeta.js';
import { LOGO } from './logo.js';

const esPC = () => window.matchMedia('(min-width: 1000px)').matches;

const vista = document.getElementById('vista');
const dlg = document.getElementById('modal');
const nf = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
/** Separadores al estilo colombiano: punto para miles y apóstrofo para millones (4'077.985; 1.234'567.890). */
function miles(n) {
  const s = String(Math.round(Math.abs(Number(n) || 0)));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    out += s[i];
    const resto = s.length - i - 1;
    if (resto > 0 && resto % 3 === 0) out += (resto / 3) % 2 === 0 ? "'" : '.';
  }
  return (Number(n) < 0 ? '-' : '') + out;
}
const pesos = { format: n => '$ ' + miles(n) };
/** Lee un valor en pesos escrito con separadores ("4'077.985" → 4077985). */
const dinero = v => { const d = String(v ?? '').replace(/\D/g, ''); return d ? Number(d) : ''; };
/** Casilla de pesos: se escribe con separadores de miles y millones. */
const inputDinero = (name, valor) => `<input type="text" name="${name}" inputmode="numeric" autocomplete="off" data-dinero value="${valor === '' || valor == null ? '' : miles(valor)}">`;

// Mientras se escribe en una casilla de pesos, se ponen los separadores solos
document.addEventListener('input', e => {
  const el = e.target;
  if (!el.matches?.('input[data-dinero]')) return;
  const digitosAntes = el.value.slice(0, el.selectionStart).replace(/\D/g, '').length;
  const v = dinero(el.value);
  el.value = v === '' ? '' : miles(v);
  let pos = 0, cuenta = 0;
  while (pos < el.value.length && cuenta < digitosAntes) { if (/\d/.test(el.value[pos])) cuenta++; pos++; }
  el.setSelectionRange(pos, pos);
});

/* =================== utilidades =================== */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const opt = (v, t, sel) => `<option value="${h(v)}"${String(sel ?? '') === String(v) ? ' selected' : ''}>${h(t)}</option>`;
const campo = (etq, control, ayuda = '') => `<label class="campo"><span>${etq}</span>${control}${ayuda ? `<small>${ayuda}</small>` : ''}</label>`;
const radio = (name, v, t, sel, extra = '') => `<label class="seg-op"><input type="radio" name="${name}" value="${h(v)}" ${String(sel ?? '') === String(v) ? 'checked' : ''} ${extra}><span>${t}</span></label>`;
const datalist = (id, l) => `<datalist id="${id}">${l.map(v => `<option value="${h(v)}">`).join('')}</datalist>`;
const imgSegura = u => (typeof u === 'string' && u.startsWith('data:image/') ? u : '');
const num = v => (v === '' || v == null ? '' : Number(v));

function leer(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name || el.type === 'file') continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; else o[el.name] ??= ''; }
    else o[el.name] = el.value.trim();
  }
  return o;
}

function guardarLocal(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } }
function leerLocal(k, def) { try { const v = localStorage.getItem(k); return v ? { ...def, ...JSON.parse(v) } : def; } catch { return def; } }

function toast(msg, tipo = 'ok', accion) {
  const t = document.createElement('div');
  t.className = `toast ${tipo}`;
  t.innerHTML = `<span>${h(msg)}</span>`;
  if (accion) {
    const b = document.createElement('button');
    b.textContent = accion.texto;
    b.onclick = () => { accion.fn(); t.remove(); };
    t.append(b);
  }
  $('#toasts').append(t);
  setTimeout(() => t.remove(), accion ? 20000 : 3500);
}

function setTitulo(texto, atras = false) {
  $('#titulo').textContent = texto;
  $('#atras').hidden = !atras;
}

function descargar(blob, nombre) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

const slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* =================== ventana modal =================== */
function modal({ titulo, cuerpo, boton = 'Guardar', alGuardar, alAbrir, peligro = false, soloCerrar = false }) {
  dlg.innerHTML = `<form class="hoja" novalidate>
    <header><h2>${h(titulo)}</h2><button type="button" class="x" data-cerrar aria-label="Cerrar">✕</button></header>
    <div class="hoja-cuerpo">${cuerpo}</div>
    <footer>${soloCerrar
      ? '<button type="button" class="btn" data-cerrar>Cerrar</button>'
      : `<button type="button" class="btn" data-cerrar>Cancelar</button><button type="submit" class="btn ${peligro ? 'btn-peligro' : 'btn-primario'}">${h(boton)}</button>`}</footer>
  </form>`;
  const form = $('form', dlg);
  $$('[data-cerrar]', dlg).forEach(b => (b.onclick = () => dlg.close()));
  let ocupado = false;
  form.onsubmit = async ev => {
    ev.preventDefault();
    if (ocupado) return;
    if (!form.checkValidity()) { form.reportValidity(); return; }
    ocupado = true;
    try {
      const r = await alGuardar?.(form);
      if (r !== false) dlg.close();
    } catch (e) {
      console.error(e);
      toast(e.message || 'Ocurrió un error', 'error');
    } finally { ocupado = false; }
  };
  if (!dlg.open) dlg.showModal();
  alAbrir?.(form);
  return form;
}

/* =================== catálogos =================== */
const TIPOS = {
  vacuna: { t: 'Vacuna', ico: '💉' },
  purga: { t: 'Purga', ico: '🪱' },
  vitamina: { t: 'Vitamina', ico: '💊' },
  descorne: { t: 'Descorne', ico: '✂️' },
  marcacion: { t: 'Marcación', ico: '🔥' },
  tratamiento: { t: 'Tratamiento', ico: '🩺' },
  pesaje: { t: 'Pesaje', ico: '⚖️' },
  servicio: { t: 'Servicio (monta / IATF)', ico: '🐂' },
  palpacion: { t: 'Palpación', ico: '🔍' },
  parto: { t: 'Parto', ico: '🍼' },
  aborto: { t: 'Aborto', ico: '⚠️' },
  destete: { t: 'Destete', ico: '🌱' },
  traslado: { t: 'Traslado de finca', ico: '🚚' },
  venta: { t: 'Venta', ico: '💰' },
  muerte: { t: 'Muerte', ico: '✝️' },
  nota: { t: 'Nota', ico: '📝' },
};
const SOLO_HEMBRAS = ['servicio', 'palpacion', 'parto', 'aborto'];
const SUGERENCIAS = {
  vacuna: ['Aftosa', 'Brucelosis (RB51)', 'Carbón sintomático', 'Rabia', 'IBR - DVB - Leptospira', 'Clostridiales 8 vías', 'Triple (carbón, edema, septicemia)'],
  purga: ['Ivermectina', 'Doramectina', 'Albendazol', 'Levamisol', 'Closantel'],
  vitamina: ['ADE', 'Complejo B', 'Selenio + vitamina E', 'Minerales inyectables', 'Hierro'],
  tratamiento: ['Oxitetraciclina', 'Penicilina', 'Antiinflamatorio', 'Cicatrizante'],
  muerte: ['Enfermedad', 'Accidente', 'Mordedura de serpiente', 'Rayo', 'Nació muerta', 'Parto difícil', 'Desconocida'],
};
const METODOS = { monta: 'Monta natural', iatf: 'IATF', ia: 'Inseminación a celo' };

function productos(tipo) {
  const set = new Set(SUGERENCIAS[tipo] || []);
  for (const e of S.eventos.values()) if (e.tipo === tipo && e.datos?.producto) set.add(e.datos.producto);
  return [...set];
}

function valoresUsados(campoA, base) {
  const set = new Set(base);
  for (const a of S.animales.values()) if (a[campoA]) set.add(a[campoA]);
  return [...set];
}

const partirRef = v => {
  if (!v) return { padreTipo: null, padreId: null };
  const i = v.indexOf(':');
  return { padreTipo: v.slice(0, i), padreId: v.slice(i + 1) };
};
const unirRef = (t, id) => (t && id ? `${t}:${id}` : '');

function selPadre(name, val, vacio = 'Desconocido', requerido = false) {
  const toros = L.lista().filter(a => a.sexo === 'M' && a.esReproductor).sort(L.porNumero);
  const paj = [...S.pajillas.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
  return `<select name="${name}" ${requerido ? 'required' : ''}><option value="">${h(vacio)}</option>
    <optgroup label="Toros de la ganadería">${toros.map(t => opt('toro:' + t.id, L.etiqueta(t) + (L.activo(t) ? ` · ${L.nombreFinca(L.fincaDe(t))}` : ' (ya no está)'), val)).join('')}</optgroup>
    <optgroup label="Pajillas IATF">${paj.map(p => opt('pajilla:' + p.id, p.nombre + (p.raza ? ' · ' + p.raza : ''), val)).join('')}</optgroup>
  </select>`;
}

function selMadre(name, val, excluir) {
  const hembras = L.lista().filter(a => a.sexo === 'H' && a.id !== excluir && (L.edadMeses(a) ?? 99) >= 12).sort(L.porNumero);
  return `<select name="${name}"><option value="">Desconocida</option>${hembras.map(a => opt(a.id, `${L.etiqueta(a)} · ${L.categoria(a)}${L.activo(a) ? '' : ' (ya no está)'}`, val)).join('')}</select>`;
}

const selFinca = (name, val, excluir) => `<select name="${name}" required>${S.config.fincas.filter(f => f.id !== excluir).map(f => opt(f.id, f.nombre + (f.maternidad ? ' (maternidad)' : ''), val)).join('')}</select>`;

/* =================== piezas de interfaz =================== */
function mini(a) {
  const src = imgSegura(a?.miniatura);
  if (src) return `<img class="mini" src="${src}" alt="" loading="lazy">`;
  return `<span class="mini mini-vacia ${a?.sexo === 'H' ? 'h' : 'm'}" aria-hidden="true">${a?.sexo === 'H' ? '♀' : '♂'}</span>`;
}

function chipRepro(r, corto = false) {
  if (!r) return '';
  if (r.prenada) return `<span class="chip-e verde">Preñada${r.fpp && !corto ? ' · parto ' + fmt(r.fpp).slice(0, 5) : ''}</span>`;
  if (r.estado === 'Servida') return `<span class="chip-e amarillo">Servida</span>`;
  if (r.estado === 'Vacía') return `<span class="chip-e rojo">Vacía</span>`;
  if (r.estado === 'Recién parida') return `<span class="chip-e azul">Recién parida</span>`;
  return '';
}

function chipEstado(a) {
  const est = L.estadoDe(a);
  if (est !== 'activo') return `<span class="chip-e gris">${L.ESTADOS[est]}</span>`;
  return a.sexo === 'H' ? chipRepro(L.repro(a)) : '';
}

function fila(a, extra = '') {
  return `<a class="fila" href="#/animal/${a.id}">
    ${mini(a)}
    <span class="fila-txt"><b>${h(L.etiqueta(a))}</b><span>${L.categoria(a)} · ${L.textoEdad(a)} · ${h(L.nombreFinca(L.fincaDe(a)))}</span>${extra ? `<span class="extra">${extra}</span>` : ''}</span>
    ${chipEstado(a)}
  </a>`;
}

const kpi = (valor, texto, sub = '') => `<div class="kpi"><b>${valor}</b><span>${h(texto)}</span>${sub ? `<small>${h(sub)}</small>` : ''}</div>`;
const dato = (k, v) => (v || v === 0 ? `<dt>${h(k)}</dt><dd>${h(v)}</dd>` : '');
const chip = (v, t, actual) => `<button type="button" class="chip ${String(v) === String(actual) ? 'on' : ''}" data-v="${h(v)}">${h(t)}</button>`;

/* =================== rutas =================== */
const RUTAS = {
  '': vInicio, inventario: vInventario, animal: vFicha, jornada: vJornada, pendientes: vPendientes,
  indicadores: vIndicadores, mas: vMas, toros: vToros, pajilla: vPajilla, ajustes: vAjustes, respaldo: vSinc, sinc: vSinc, ayuda: vAyuda,
};
const NAV_DE = { animal: 'inventario', pajilla: 'toros', respaldo: 'sinc', ayuda: 'mas' };
const NAV_MOVIL = { toros: 'mas', ajustes: 'mas', sinc: 'mas', indicadores: 'mas' };

function render() {
  const [ruta = '', ...args] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  try {
    (RUTAS[ruta] || vInicio)(...args);
  } catch (e) {
    console.error(e);
    vista.innerHTML = `<div class="card aviso-error">Ocurrió un error mostrando esta pantalla: ${h(e.message)}</div>`;
  }
  const nav = NAV_DE[ruta] ?? (ruta in RUTAS ? ruta : '');
  const navMovil = NAV_MOVIL[nav] ?? nav;
  $$('.nav a').forEach(a => a.classList.toggle('activo', a.dataset.ruta === (a.classList.contains('solo-pc') || esPC() ? nav : navMovil)));
  const n = L.pendientes().filter(g => g.nivel === 'alta').reduce((s, g) => s + g.items.length, 0);
  const b = $('#badge');
  b.hidden = !n;
  b.textContent = n > 99 ? '99+' : n;
}

const scrolls = {};
let hashPrevio = location.hash;
window.addEventListener('hashchange', () => {
  scrolls[hashPrevio] = window.scrollY;
  hashPrevio = location.hash;
  if (dlg.open) dlg.close();
  render();
  window.scrollTo(0, scrolls[location.hash] || 0);
});
$('#atras').onclick = () => (history.length > 1 ? history.back() : (location.hash = '#/inventario'));

/* =================== INICIO =================== */
function vInicio() {
  setTitulo(S.config.nombre);
  const todos = L.lista();
  if (!todos.length) {
    vista.innerHTML = `
      <div class="card bienvenida">
        <div class="logo-grande">${LOGO}</div>
        <h2>Bienvenido</h2>
        <p>El inventario se guarda <b>dentro de este equipo</b>, así que funciona sin internet en la finca.${nube.estado.configurada ? ' Si otro equipo ya tiene los datos, conecte este a la nube para traerlos.' : ''}</p>
        <div class="botones-col">
          ${nube.estado.configurada ? '<a class="btn btn-primario" href="#/sinc">☁️ Conectar a la nube y traer los datos</a>' : ''}
          <button class="btn ${nube.estado.configurada ? '' : 'btn-primario'}" data-acc="nuevo">+ Agregar el primer animal</button>
          <button class="btn" data-acc="ejemplo">Cargar datos de ejemplo para conocer la app</button>
          <a class="btn" href="#/sinc">Cargar un respaldo</a>
          <a class="btn btn-texto" href="#/ayuda">¿Cómo funciona?</a>
        </div>
      </div>`;
    $('[data-acc=nuevo]').onclick = () => formAnimal();
    $('[data-acc=ejemplo]').onclick = async () => { await cargarEjemplo(); toast('Datos de ejemplo cargados'); render(); };
    return;
  }
  const act = todos.filter(L.activo);
  const hembrasRep = act.filter(a => ['Vaca', 'Novilla de vientre'].includes(L.categoria(a)));
  const pren = hembrasRep.filter(a => L.repro(a).prenada);
  const prox = pren.filter(a => { const r = L.repro(a); return r.fpp && dias(hoy(), r.fpp) <= S.config.diasAntesParto; }).length;
  const pend = L.pendientes();
  const dr = diasSinCopia();
  const porFinca = S.config.fincas.map(f => {
    const aqui = act.filter(a => L.fincaDe(a) === f.id);
    const cats = {};
    aqui.forEach(a => { const c = L.categoria(a); cats[c] = (cats[c] || 0) + 1; });
    return { f, n: aqui.length, cats };
  });

  vista.innerHTML = `
    ${dr === null || dr > 30 ? `<a class="aviso" href="#/sinc">💾 ${dr === null ? 'Estos datos todavía no tienen ninguna copia de seguridad.' : `La última copia de seguridad fue hace ${dr} días.`} Toque aquí para ${nube.estado.configurada ? 'sincronizar o respaldar' : 'guardar una copia'}.</a>` : ''}
    ${todos.some(a => a.ejemplo) ? `<a class="aviso info" href="#/mas">Está viendo datos de ejemplo. Puede quitarlos en <b>Más</b>.</a>` : ''}
    <div class="kpis">
      ${kpi(act.length, 'Animales activos')}
      ${kpi(hembrasRep.length, 'Vacas y novillas de vientre')}
      ${kpi(pren.length, 'Preñadas', hembrasRep.length ? Math.round((pren.length / hembrasRep.length) * 100) + '% de preñez' : '')}
      ${kpi(prox, 'Paren pronto', `próximos ${S.config.diasAntesParto} días`)}
    </div>
    <h2 class="sec">Fincas</h2>
    <div class="fincas">${porFinca.map(({ f, n, cats }) => `
      <button class="card finca" data-finca="${h(f.id)}">
        <span class="finca-nom">${h(f.nombre)}${f.maternidad ? ' <small>maternidad</small>' : ''}</span>
        <b>${n}</b>
        <span class="finca-cats">${L.CATEGORIAS.filter(c => cats[c]).map(c => L.cuantos(cats[c], c)).join(' · ') || 'Sin animales'}</span>
      </button>`).join('')}
    </div>
    <h2 class="sec">Pendientes para la visita</h2>
    ${pend.length ? `<div class="card lista-p">${pend.map(g => `
      <a class="fila-p ${g.nivel}" href="#/pendientes/${g.id}"><span>${g.ico}</span><span class="fila-txt"><b>${h(g.titulo)}</b></span><span class="cuenta">${g.items.length}</span></a>`).join('')}</div>`
      : '<p class="vacio">Todo al día ✔</p>'}
    <div class="acciones-grandes">
      <button class="btn btn-primario" data-acc="nuevo">+ Nuevo animal</button>
      <button class="btn" data-acc="parto">🍼 Registrar parto</button>
      <a class="btn" href="#/jornada">🧰 Jornada de trabajo</a>
    </div>`;
  $$('[data-finca]').forEach(b => (b.onclick = () => { F.finca = b.dataset.finca; F.estado = 'activo'; guardarLocal('filtroInv', F); location.hash = '#/inventario'; }));
  $('[data-acc=nuevo]').onclick = () => formAnimal();
  $('[data-acc=parto]').onclick = elegirMadreParto;
}

/** Días desde la última copia de los datos fuera de este equipo (nube sin pendientes, carpeta o archivo). */
function diasSinCopia() {
  const fechas = [meta('ultimoRespaldo'), meta('ultimoRespaldoCarpeta')];
  if (nube.estado.pendientes === 0) fechas.push(meta('ultimaSinc'));
  const u = fechas.filter(Boolean).sort().at(-1);
  return u ? dias(u.slice(0, 10), hoy()) : null;
}

function elegirMadreParto() {
  const hembras = L.lista().filter(a => L.activo(a) && ['Vaca', 'Novilla de vientre'].includes(L.categoria(a)));
  const conFpp = hembras.map(a => ({ a, r: L.repro(a) }))
    .sort((x, y) => (x.r.fpp || '9999').localeCompare(y.r.fpp || '9999') || L.porNumero(x.a, y.a));
  modal({
    titulo: 'Registrar parto', boton: 'Continuar',
    cuerpo: campo('¿Qué vaca parió?', `<select name="madre" required><option value="">Seleccione…</option>${conFpp.map(({ a, r }) => opt(a.id, `${L.etiqueta(a)}${r.fpp ? ` · parto probable ${fmt(r.fpp)}` : ''}`)).join('')}</select>`, 'Primero aparecen las que tienen parto más cercano.'),
    alGuardar: f => { const m = S.animales.get(leer(f).madre); dlg.close(); formParto(m); return false; },
  });
}

/* =================== INVENTARIO =================== */
const F = { ...leerLocal('filtroInv', { finca: '', cat: '', sexo: '', estado: 'activo' }), q: '' };

function vInventario() {
  setTitulo('Inventario');
  vista.innerHTML = `
    <div class="buscador"><input type="search" id="q" placeholder="🔎 Buscar por consecutivo, vientre (ej. v23) o nombre" value="${h(F.q)}" autocomplete="off"></div>
    <div class="chips" id="ch-finca">${chip('', 'Todas las fincas', F.finca)}${S.config.fincas.map(f => chip(f.id, f.nombre, F.finca)).join('')}</div>
    <div class="filtros">
      <select id="f-cat" aria-label="Categoría"><option value="">Todas las categorías</option>${L.CATEGORIAS.map(c => opt(c, c, F.cat)).join('')}</select>
      <select id="f-sexo" aria-label="Sexo">${opt('', 'Hembras y machos', F.sexo)}${opt('H', 'Hembras', F.sexo)}${opt('M', 'Machos', F.sexo)}</select>
      <select id="f-estado" aria-label="Estado">${opt('activo', 'En la ganadería', F.estado)}${opt('vendido', 'Vendidos', F.estado)}${opt('muerto', 'Muertos', F.estado)}${opt('', 'Todos', F.estado)}</select>
    </div>
    <div class="resumen" id="resumen-inv"></div>
    <div class="lista" id="lista-inv"></div>
    <button class="fab" id="fab" aria-label="Nuevo animal">+</button>`;

  const pintar = () => {
    guardarLocal('filtroInv', { finca: F.finca, cat: F.cat, sexo: F.sexo, estado: F.estado });
    const q = F.q.toLowerCase();
    const res = L.lista().filter(a =>
      (!F.estado || L.estadoDe(a) === F.estado) &&
      (!F.finca || L.fincaDe(a) === F.finca) &&
      (!F.cat || L.categoria(a) === F.cat) &&
      (!F.sexo || a.sexo === F.sexo) &&
      L.coincide(a, q),
    ).sort(L.porNumero);
    $('#resumen-inv').textContent = `${res.length} animal${res.length === 1 ? '' : 'es'}`;
    if (!res.length) { $('#lista-inv').innerHTML = '<p class="vacio">No hay animales con estos filtros.</p>'; return; }
    if (esPC()) { tablaInventario(res); return; }
    $('#lista-inv').innerHTML = res.map(a => fila(a)).join('');
  };
  const tablaInventario = res => {
    const col = COLUMNAS.find(c => c.k === ORDEN.k) || COLUMNAS[0];
    const filas = res.map(a => ({ a, v: Object.fromEntries(COLUMNAS.map(c => [c.k, c.v(a)])) }));
    if (col.k !== 'numero') {
      filas.sort((x, y) => {
        const p = x.v[col.k], q = y.v[col.k];
        if (p === q) return L.porNumero(x.a, y.a);
        if (p === '' || p == null) return 1;
        if (q === '' || q == null) return -1;
        return (typeof p === 'number' ? p - q : String(p).localeCompare(String(q), 'es', { numeric: true })) * ORDEN.dir;
      });
    } else if (ORDEN.dir < 0) filas.reverse();
    $('#lista-inv').innerHTML = `<div class="card tabla-inv"><div class="tabla-scroll"><table>
      <thead><tr>${COLUMNAS.map(c => `<th><button type="button" data-orden="${c.k}">${c.t}${c.k === col.k ? (ORDEN.dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('')}</tr></thead>
      <tbody>${filas.map(({ a, v }) => `<tr data-id="${a.id}" tabindex="0">${COLUMNAS.map(c => `<td>${c.html ? c.html(a, v[c.k]) : h(c.f ? c.f(v[c.k]) : v[c.k])}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div></div>`;
    $$('[data-orden]').forEach(b => (b.onclick = () => {
      ORDEN.dir = ORDEN.k === b.dataset.orden ? -ORDEN.dir : 1;
      ORDEN.k = b.dataset.orden;
      pintar();
    }));
    $$('.tabla-inv tbody tr').forEach(tr => {
      tr.onclick = () => (location.hash = '#/animal/' + tr.dataset.id);
      tr.onkeydown = e => { if (e.key === 'Enter') tr.onclick(); };
    });
  };
  $('#q').oninput = e => { F.q = e.target.value; pintar(); };
  $$('#ch-finca .chip').forEach(b => (b.onclick = () => { F.finca = b.dataset.v; $$('#ch-finca .chip').forEach(x => x.classList.toggle('on', x === b)); pintar(); }));
  $('#f-cat').onchange = e => { F.cat = e.target.value; pintar(); };
  $('#f-sexo').onchange = e => { F.sexo = e.target.value; pintar(); };
  $('#f-estado').onchange = e => { F.estado = e.target.value; pintar(); };
  $('#fab').onclick = () => formAnimal(null, F.finca ? { fincaId: F.finca } : {});
  pintar();
}

const ORDEN = { k: 'numero', dir: 1 };
const COLUMNAS = [
  { k: 'numero', t: 'Consecutivo', v: a => a.numero || '', html: a => `<span class="celda-animal">${mini(a)}<b>${h(a.numero ? '#' + a.numero : 'Sin número')}</b></span>` },
  { k: 'chapeta', t: 'Vientre', v: a => L.chapeta(a), html: a => (L.chapeta(a) ? `<span class="chapeta">${h(L.chapeta(a))}</span>` : '') },
  { k: 'nombre', t: 'Nombre', v: a => a.nombre || '' },
  { k: 'sexo', t: 'Sexo', v: a => (a.sexo === 'H' ? 'Hembra' : 'Macho') },
  { k: 'cat', t: 'Categoría', v: a => L.categoria(a) },
  { k: 'edad', t: 'Edad', v: a => L.edadMeses(a) ?? '', html: a => h(L.textoEdad(a)) },
  { k: 'finca', t: 'Finca', v: a => L.nombreFinca(L.fincaDe(a)) },
  { k: 'repro', t: 'Reproducción', v: a => (a.sexo === 'H' && L.activo(a) ? L.repro(a).estado : ''), html: a => chipEstado(a) },
  { k: 'fpp', t: 'Parto probable', v: a => (a.sexo === 'H' ? L.repro(a).fpp || '' : ''), f: fmtVacio },
  { k: 'madre', t: 'Madre', v: a => (a.madreId ? L.etiqueta(S.animales.get(a.madreId)) : '') },
  { k: 'padre', t: 'Padre', v: a => L.padreDe(a)?.nombre || '' },
  { k: 'peso', t: 'Último peso', v: a => L.ultimoPeso(a)?.peso ?? '', f: x => (x === '' ? '' : nf.format(x) + ' kg') },
];
function fmtVacio(s) { return s ? fmt(s) : ''; }

/* =================== HOJA DE VIDA =================== */
let urlsGaleria = [];

function vFicha(id) {
  const a = S.animales.get(id);
  if (!a) { setTitulo('Animal', true); vista.innerHTML = '<p class="vacio">Este animal no existe o fue eliminado.</p>'; return; }
  setTitulo(L.etiqueta(a), true);
  const est = L.estadoDe(a), cat = L.categoria(a);
  const r = a.sexo === 'H' ? L.repro(a) : null;
  const hijos = L.hijos(a);
  const historial = [...L.evs(a.id)].reverse();
  const peso = L.ultimoPeso(a);
  const alertas = L.pendientes().flatMap(g => g.items.filter(it => it.a.id === a.id).map(it => ({ g, it })));
  const puedeParir = a.sexo === 'H' && ['Vaca', 'Novilla de vientre'].includes(cat);

  vista.innerHTML = `
    <section class="ficha-top">
      <button class="foto-principal" id="btn-foto" aria-label="Foto">${imgSegura(a.miniatura) ? `<img id="img-principal" src="${imgSegura(a.miniatura)}" alt="Foto de ${h(L.etiqueta(a))}">` : '<span>📷<br>Agregar foto</span>'}</button>
      <div class="ficha-id">
        <h2>${a.numero ? '#' + h(a.numero) : 'Sin número'}${L.chapeta(a) ? ` <span class="chapeta grande" title="Número de vientre (arete amarillo)">${h(L.chapeta(a))}</span>` : ''}</h2>
        ${a.nombre ? `<p class="nombre">${h(a.nombre)}</p>` : ''}
        <div class="chips-est">
          <span class="chip-e">${a.sexo === 'H' ? '♀' : '♂'} ${cat}</span>
          <span class="chip-e">📍 ${h(L.nombreFinca(L.fincaDe(a)))}</span>
          ${est !== 'activo' ? `<span class="chip-e gris">${L.ESTADOS[est]}</span>` : ''}
          ${est === 'activo' ? chipRepro(r) : ''}
        </div>
      </div>
    </section>
    <div class="botones">
      ${est === 'activo' ? `<button class="btn btn-primario" data-acc="evento">+ Registrar</button>
      ${puedeParir ? '<button class="btn" data-acc="parto">🍼 Parto</button>' : ''}
      <button class="btn" data-acc="mover">🚚 Mover</button>` : ''}
      <button class="btn" data-acc="editar">✏️ Editar</button>
    </div>
    <div class="ficha-cols"><div>
    ${alertas.length ? `<div class="card alertas">${alertas.map(({ g, it }) => `<a href="#/pendientes/${g.id}" class="alerta ${g.nivel}">${g.ico} <b>${h(g.titulo)}</b> · ${h(it.detalle)}</a>`).join('')}</div>` : ''}
    <div class="card"><h3>Datos</h3><dl class="datos">
      ${dato('Consecutivo', a.numero ? '#' + a.numero : 'Sin asignar')}
      ${a.sexo === 'H' ? dato('Número de vientre', L.chapeta(a) || 'Sin chapeta') : ''}
      ${dato('Sexo', a.sexo === 'H' ? 'Hembra' : 'Macho')}
      ${dato('Nacimiento', a.fechaNac ? `${fmt(a.fechaNac)} (${L.textoEdad(a)})` : 'Desconocido')}
      ${dato('Raza', a.raza)}${dato('Color', a.color)}${dato('Hierro', a.hierro)}
      ${dato('Peso al nacer', a.pesoNac ? a.pesoNac + ' kg' : '')}
      ${dato('Último peso', peso && peso.fecha !== a.fechaNac ? `${nf.format(peso.peso)} kg (${fmt(peso.fecha)})` : '')}
      ${dato('Origen', a.origen === 'comprado' ? 'Comprado' : 'Nacido en la ganadería')}
      ${a.sexo === 'M' && a.esReproductor ? dato('Función', 'Toro reproductor (padrote)') : ''}
      ${dato('Notas', a.notas)}
    </dl></div>
    ${r && cat !== 'Ternera' && cat !== 'Novilla de levante' ? cardRepro(a, r) : ''}
    <div class="card"><h3>Genealogía</h3>${arbol(a)}</div>
    </div><div>
    <div class="card"><h3>Hijos (${hijos.length})</h3>${hijos.length ? `<div class="lista">${hijos.map(x => fila(x, x.fechaNac ? 'Nació ' + fmt(x.fechaNac) : '')).join('')}</div>` : '<p class="vacio">Sin hijos registrados.</p>'}</div>
    <div class="card"><h3>Fotos</h3><div class="galeria" id="galeria"></div><button class="btn" id="btn-foto2">📷 Agregar foto</button></div>
    <div class="card"><h3>Historial (${historial.length})</h3>${historial.length ? `<ul class="historial">${historial.map(itemHist).join('')}</ul>` : '<p class="vacio">Sin registros todavía.</p>'}</div>
    </div></div>
    <button class="btn btn-texto peligro" data-acc="eliminar">Eliminar este animal</button>`;

  $('[data-acc=evento]') && ($('[data-acc=evento]').onclick = () => formEvento(a));
  $('[data-acc=parto]') && ($('[data-acc=parto]').onclick = () => formParto(a));
  $('[data-acc=mover]') && ($('[data-acc=mover]').onclick = () => formEvento(a, 'traslado'));
  $('[data-acc=editar]').onclick = () => formAnimal(a);
  $('[data-acc=eliminar]').onclick = async () => {
    if (!confirm(`¿Eliminar ${L.etiqueta(a)} y todo su historial? Esto no se puede deshacer.\n\nSi el animal se vendió o murió, mejor registre "Venta" o "Muerte".`)) return;
    await borrarAnimal(a.id);
    toast('Animal eliminado');
    location.hash = '#/inventario';
  };
  $('#btn-foto2').onclick = () => pedirFoto(a.id);
  $$('[data-ev]').forEach(b => (b.onclick = () => opcionesEvento(a, S.eventos.get(b.dataset.ev))));
  cargarGaleria(a);
}

function cardRepro(a, r) {
  const iep = L.iepPropio(a);
  const filas = [];
  filas.push(dato('Estado', r.estado));
  if (r.prenada) {
    filas.push(dato('Parto probable', r.fpp ? `${fmt(r.fpp)} (${faltan(r.fpp)})` : 'Sin fecha (registre meses en la palpación)'));
    if (r.mesesGestacion != null) filas.push(dato('Gestación', `${nf.format(Math.round(r.mesesGestacion * 2) / 2)} meses aprox.`));
    if (r.padre) filas.push(dato('Padre probable', r.padre.nombre));
  }
  if (r.estado === 'Servida') {
    filas.push(dato('Último servicio', `${fmt(r.ultServ.fecha)} (hace ${r.diasServida} días)`));
    filas.push(dato('Método', METODOS[r.ultServ.datos.metodo] || ''));
    if (r.padre) filas.push(dato('Con', r.padre.nombre));
  }
  filas.push(dato('Partos', `${L.totalPartos(a)}${Number(a.partosPrevios) ? ` (${a.partosPrevios} antes de la app)` : ''}`));
  if (r.ultParto) filas.push(dato('Último parto', `${fmt(r.ultParto.fecha)} (hace ${dias(r.ultParto.fecha, hoy())} días)`));
  if (r.diasAbierta != null && !r.prenada) filas.push(dato('Días abierta', r.diasAbierta));
  if (iep) filas.push(dato('Intervalo entre partos', `${Math.round(iep)} días (${nf.format(iep / 30.44)} meses)`));
  return `<div class="card"><h3>Reproducción</h3><dl class="datos">${filas.join('')}</dl></div>`;
}

function caja(rol, a, texto) {
  if (a) return `<a class="caja" href="#/animal/${a.id}">${mini(a)}<span><small>${rol}</small><b>${h(L.etiqueta(a))}</b><small>${L.categoria(a)}</small></span></a>`;
  return `<div class="caja vacia"><span class="mini mini-vacia">?</span><span><small>${rol}</small><b>${h(texto || 'Desconocido')}</b></span></div>`;
}

function cajaPadre(rol, ref) {
  if (ref?.animal) return caja(rol, ref.animal);
  if (ref?.pajilla) return `<a class="caja" href="#/pajilla/${ref.id}"><span class="mini mini-vacia">🧪</span><span><small>${rol} · pajilla IATF</small><b>${h(ref.pajilla.nombre)}</b><small>${h(ref.pajilla.raza || '')}</small></span></a>`;
  return caja(rol, null);
}

function arbol(a) {
  const madre = S.animales.get(a.madreId);
  const padre = L.padreDe(a);
  const abuelos = x => (x && (x.madreId || x.padreId)
    ? `<div class="abuelos">${caja('Abuela', S.animales.get(x.madreId))}${cajaPadre('Abuelo', L.padreDe(x))}</div>` : '');
  return `<div class="arbol">
    <div class="rama">${caja('Madre', madre)}${abuelos(madre)}</div>
    <div class="rama">${cajaPadre('Padre', padre)}${padre?.animal ? abuelos(padre.animal) : ''}</div>
  </div>`;
}

function resumenEvento(e) {
  const d = e.datos || {};
  const unir = l => l.filter(x => x || x === 0).map(h).join(' · ');
  switch (e.tipo) {
    case 'vacuna': case 'purga': case 'vitamina': return unir([d.producto, d.dosis, d.lote && 'Lote ' + d.lote]);
    case 'tratamiento': return unir([d.diagnostico, d.producto, d.dosis]);
    case 'pesaje': return d.peso ? `${nf.format(d.peso)} kg` : '';
    case 'destete': return d.peso ? `Peso: ${nf.format(d.peso)} kg` : '';
    case 'marcacion': return d.chapeta ? `Chapeta de vientre ${h(d.chapeta)}` : d.numero ? `Consecutivo #${h(d.numero)}` : '';
    case 'servicio': return unir([METODOS[d.metodo], L.refPadre(d.padreTipo, d.padreId)?.nombre, d.protocolo, d.inseminador]);
    case 'palpacion': return d.resultado === 'prenada'
      ? unir([`Preñada${Number(d.meses) ? ` · ${d.meses} meses` : ''}`, L.refPadre(d.padreTipo, d.padreId)?.nombre && 'Padre: ' + L.refPadre(d.padreTipo, d.padreId).nombre, d.veterinario])
      : unir(['Vacía', d.veterinario]);
    case 'parto': {
      const c = S.animales.get(d.criaId);
      return `${d.sexo === 'H' ? 'Hembra' : 'Macho'}${d.peso ? ` · ${h(d.peso)} kg` : ''}${d.dificultad && d.dificultad !== 'Normal' ? ' · ' + h(d.dificultad) : ''}${d.muerta ? ' · nació muerta' : ''}${c ? ` · <a href="#/animal/${c.id}">ver cría</a>` : ''}`;
    }
    case 'traslado': return `${h(L.nombreFinca(d.deFinca))} → <b>${h(L.nombreFinca(d.aFinca))}</b>`;
    case 'venta': return unir([d.motivo, d.peso && nf.format(d.peso) + ' kg', d.precioKg && pesos.format(d.precioKg) + '/kg', d.total && pesos.format(d.total), d.comprador]);
    case 'muerte': return h(d.causa || '');
    default: return '';
  }
}

function itemHist(e) {
  const T = TIPOS[e.tipo] || { t: e.tipo, ico: '•' };
  const res = resumenEvento(e);
  const titulo = e.tipo === 'servicio' ? (e.datos?.metodo === 'monta' ? 'Monta' : 'Inseminación') : T.t;
  return `<li><span class="ico">${T.ico}</span><div class="h-txt"><div><b>${titulo}</b> <time>${fmt(e.fecha)}</time></div>${res ? `<p>${res}</p>` : ''}${e.notas ? `<p class="nota">${h(e.notas)}</p>` : ''}</div><button type="button" class="mini-btn" data-ev="${e.id}" aria-label="Opciones">⋯</button></li>`;
}

function opcionesEvento(a, e) {
  if (!e) return;
  const T = TIPOS[e.tipo];
  modal({
    titulo: `${T.ico} ${T.t} · ${fmt(e.fecha)}`, soloCerrar: true,
    cuerpo: `<p>${resumenEvento(e) || ''}</p>${e.notas ? `<p class="nota">${h(e.notas)}</p>` : ''}
      <div class="botones-col">
        ${e.tipo !== 'parto' ? '<button type="button" class="btn" id="ev-editar">✏️ Editar</button>' : ''}
        <button type="button" class="btn btn-peligro" id="ev-borrar">🗑️ Eliminar registro</button>
      </div>`,
    alAbrir: () => {
      $('#ev-editar') && ($('#ev-editar').onclick = () => formEvento(a, e.tipo, e));
      $('#ev-borrar').onclick = async () => {
        const extra = e.tipo === 'parto' ? '\n\nLa cría NO se elimina; si fue un error, elimínela desde su hoja de vida.' : '';
        if (!confirm(`¿Eliminar este registro de ${T.t.toLowerCase()}?${extra}`)) return;
        await borrarEvento(e.id);
        dlg.close();
        toast('Registro eliminado');
        render();
      };
    },
  });
}

/* ---------- fotos ---------- */
function pedirFoto(id) {
  const inp = $('#archivo-foto');
  inp.value = '';
  inp.onchange = async () => {
    const file = inp.files[0];
    if (!file) return;
    try {
      toast('Guardando foto…');
      await agregarFoto(id, file);
      toast('Foto guardada');
      render();
    } catch (e) { toast('No se pudo guardar la foto: ' + e.message, 'error'); }
  };
  inp.click();
}

async function cargarGaleria(a) {
  const g = $('#galeria');
  if (!g) return;
  urlsGaleria.forEach(u => URL.revokeObjectURL(u));
  urlsGaleria = [];
  const fotos = await fotosDe(a.id);
  if (!document.body.contains(g)) return;
  const principal = fotos.find(f => f.id === a.fotoId);
  $('#btn-foto').onclick = () => (principal ? verFoto(a, principal) : pedirFoto(a.id));
  if (!fotos.length) { g.innerHTML = '<p class="vacio">Sin fotos.</p>'; return; }
  g.innerHTML = fotos.map((f, i) => {
    const u = f.blob ? URL.createObjectURL(f.blob) : imgSegura(f.mini);
    if (f.blob) urlsGaleria.push(u);
    return `<button type="button" class="foto-g${f.id === a.fotoId ? ' principal' : ''}" data-i="${i}"><img src="${u}" alt="Foto del ${fmt(f.fecha)}"></button>`;
  }).join('');
  $$('.foto-g', g).forEach(b => (b.onclick = () => verFoto(a, fotos[b.dataset.i])));
  if (principal?.blob) { const img = $('#img-principal'); if (img) img.src = URL.createObjectURL(principal.blob); }
  // Fotos tomadas en otro equipo: bajar la imagen grande si hay señal
  const faltan = fotos.filter(f => !f.blob);
  if (faltan.length && nube.estaConectada() && navigator.onLine) {
    let alguna = false;
    for (const f of faltan) alguna = !!(await nube.descargarFoto(f.id)) || alguna;
    if (alguna && document.body.contains(g)) cargarGaleria(a);
  }
}

function verFoto(a, foto) {
  const u = foto.blob ? URL.createObjectURL(foto.blob) : imgSegura(foto.mini);
  modal({
    titulo: `Foto · ${fmt(foto.fecha)}`, soloCerrar: true,
    cuerpo: `<img class="foto-grande" src="${u}" alt="">
      ${foto.blob ? '' : '<p class="ayuda">Esta foto se tomó en otro equipo. Se ve en tamaño pequeño hasta que se descargue con señal.</p>'}
      <div class="botones-col">
        ${foto.id !== a.fotoId ? '<button type="button" class="btn" id="f-principal">⭐ Usar como foto principal</button>' : ''}
        <button type="button" class="btn" id="f-otra">📷 Agregar otra foto</button>
        <button type="button" class="btn btn-peligro" id="f-borrar">🗑️ Eliminar foto</button>
      </div>`,
    alAbrir: () => {
      if (foto.blob) dlg.addEventListener('close', () => URL.revokeObjectURL(u), { once: true });
      $('#f-principal') && ($('#f-principal').onclick = async () => { await hacerPrincipal(foto); dlg.close(); render(); });
      $('#f-otra').onclick = () => { dlg.close(); pedirFoto(a.id); };
      $('#f-borrar').onclick = async () => { if (!confirm('¿Eliminar esta foto?')) return; await borrarFoto(foto); dlg.close(); toast('Foto eliminada'); render(); };
    },
  });
}

/* =================== FORMULARIO DE ANIMAL =================== */
function formAnimal(a = null, preset = {}) {
  const v = a ? { ...a } : { sexo: '', fincaId: S.config.fincas[0]?.id, origen: 'nacido', ...preset };
  const conTraslados = a && L.evs(a.id).some(e => e.tipo === 'traslado');
  const razas = valoresUsados('raza', ['Brahman', 'Cebú comercial', 'Gyr', 'Gyr x Brahman', 'Brahman x Angus', 'Romosinuano', 'BON', 'Normando', 'Simmental x Cebú']);
  const colores = valoresUsados('color', ['Blanca', 'Roja', 'Gris', 'Negra', 'Mora', 'Pinta', 'Bermeja']);
  modal({
    titulo: a ? `Editar ${L.etiqueta(a)}` : 'Nuevo animal',
    boton: a ? 'Guardar cambios' : 'Agregar animal',
    cuerpo: `
      ${campo('Sexo *', `<div class="seg">${radio('sexo', 'H', '♀ Hembra', v.sexo, 'required')}${radio('sexo', 'M', '♂ Macho', v.sexo)}</div>`)}
      <div class="fila2">
        ${campo('Número consecutivo', `<input name="numero" value="${h(a ? v.numero : (v.numero ?? L.siguienteConsecutivo()))}" autocomplete="off" inputmode="numeric">`, a ? 'Número histórico del animal.' : `Siguiente disponible: ${L.siguienteConsecutivo()}. Déjelo vacío si aún no está marcado.`)}
        <div class="solo-h">${campo('Número de vientre (chapeta)', `<input name="chapeta" value="${h(v.chapeta)}" autocomplete="off" inputmode="numeric">`, 'Arete amarillo. Solo para vacas y novillas de vientre.')}</div>
      </div>
      ${campo('Nombre', `<input name="nombre" value="${h(v.nombre)}" autocomplete="off">`)}
      <div class="fila2">${campo('Fecha de nacimiento', `<input type="date" name="fechaNac" value="${h(v.fechaNac)}" max="${hoy()}">`)}${campo('Peso al nacer (kg)', `<input type="number" name="pesoNac" value="${h(v.pesoNac)}" min="0" step="0.1" inputmode="decimal">`)}</div>
      <div class="fila2">${campo('Raza', `<input name="raza" list="dl-raza" value="${h(v.raza)}">${datalist('dl-raza', razas)}`)}${campo('Color', `<input name="color" list="dl-color" value="${h(v.color)}">${datalist('dl-color', colores)}`)}</div>
      <div class="fila2">${campo('Hierro', `<input name="hierro" value="${h(v.hierro)}">`)}${campo(conTraslados ? 'Finca de llegada' : 'Finca', selFinca('fincaId', v.fincaId), conTraslados ? 'La finca actual cambia con "Mover".' : '')}</div>
      ${campo('Madre', selMadre('madreId', v.madreId, a?.id))}
      ${campo('Padre', selPadre('padre', unirRef(v.padreTipo, v.padreId)), S.pajillas.size ? '' : 'Las pajillas de IATF se agregan en Más → Toros y pajillas.')}
      ${campo('Origen', `<select name="origen">${opt('nacido', 'Nacido en la ganadería', v.origen)}${opt('comprado', 'Comprado', v.origen)}</select>`)}
      <div class="solo-h">${campo('Partos antes de usar la app', `<input type="number" name="partosPrevios" min="0" step="1" value="${h(v.partosPrevios || '')}" inputmode="numeric">`, 'Para vacas que ya habían parido. Así quedan como "Vaca".')}</div>
      <div class="solo-m"><label class="check"><input type="checkbox" name="esReproductor" ${v.esReproductor ? 'checked' : ''}> Es toro reproductor (padrote)</label></div>
      ${campo('Notas', `<textarea name="notas" rows="2">${h(v.notas)}</textarea>`)}
      ${a ? '' : campo('Foto', '<input type="file" name="foto" accept="image/*">')}`,
    alAbrir: f => {
      const upd = () => {
        const s = $('[name=sexo]:checked', f)?.value;
        $$('.solo-h', f).forEach(el => (el.hidden = s !== 'H'));
        $('.solo-m', f).hidden = s !== 'M';
      };
      $$('[name=sexo]', f).forEach(r => (r.onchange = upd));
      upd();
    },
    alGuardar: async f => {
      const o = leer(f);
      if (!confirmarNumeros(o.numero, o.sexo === 'H' ? o.chapeta : '', a?.id)) return false;
      const datos = {
        ...(a || {}),
        numero: o.numero, chapeta: o.sexo === 'H' ? o.chapeta : '', nombre: o.nombre, sexo: o.sexo, fechaNac: o.fechaNac, pesoNac: num(o.pesoNac),
        raza: o.raza, color: o.color, hierro: o.hierro, fincaId: o.fincaId, madreId: o.madreId || null,
        ...partirRef(o.padre), origen: o.origen,
        partosPrevios: o.sexo === 'H' ? num(o.partosPrevios) : '',
        esReproductor: o.sexo === 'M' && o.esReproductor, notas: o.notas,
      };
      const g = await guardarAnimal(datos);
      const file = $('[name=foto]', f)?.files?.[0];
      if (file) { try { await agregarFoto(g.id, file); } catch (e) { toast('El animal se guardó, pero la foto no: ' + e.message, 'error'); } }
      toast(a ? 'Cambios guardados' : 'Animal agregado');
      dlg.close();
      if (!a) location.hash = `#/animal/${g.id}`; else render();
      return false;
    },
  });
}

/** Avisa si el consecutivo ya se usó (en toda la historia) o si la chapeta la tiene otra hembra activa. */
function confirmarNumeros(numero, chap, excluirId) {
  const dn = L.numeroRepetido(numero, excluirId);
  if (dn && !confirm(`El consecutivo #${numero} ya lo tiene ${L.etiqueta(dn)}${L.activo(dn) ? '' : ` (${L.ESTADOS[L.estadoDe(dn)].toLowerCase()})`}. Los consecutivos no se deben repetir. ¿Guardar de todas formas?`)) return false;
  const dc = L.chapetaRepetida(chap, excluirId);
  if (dc && !confirm(`La chapeta de vientre ${chap} ya la tiene ${L.etiqueta(dc)}. ¿Guardar de todas formas?`)) return false;
  return true;
}

/* =================== EVENTOS =================== */
function tiposPara(a) {
  return Object.entries(TIPOS).filter(([k]) => a.sexo === 'H' || !SOLO_HEMBRAS.includes(k));
}

function padrePorDefecto(a) {
  const r = L.repro(a);
  if (r?.padre) return unirRef(r.padre.tipo, r.padre.id);
  const t = L.toroDeFinca(L.fincaDe(a));
  return t ? 'toro:' + t.id : '';
}

function camposEvento(tipo, a, d = {}, jornada = false) {
  switch (tipo) {
    case 'vacuna': case 'purga': case 'vitamina':
      return `${campo('Producto *', `<input name="producto" list="dl-prod" required value="${h(d.producto)}" autocomplete="off">${datalist('dl-prod', productos(tipo))}`)}
        <div class="fila2">${campo('Dosis', `<input name="dosis" value="${h(d.dosis)}" placeholder="ej. 5 ml">`)}${campo('Lote', `<input name="lote" value="${h(d.lote)}">`)}</div>`;
    case 'tratamiento':
      return `${campo('Diagnóstico / motivo', `<input name="diagnostico" value="${h(d.diagnostico)}">`)}
        <div class="fila2">${campo('Producto', `<input name="producto" list="dl-prod" value="${h(d.producto)}">${datalist('dl-prod', productos(tipo))}`)}${campo('Dosis', `<input name="dosis" value="${h(d.dosis)}">`)}</div>`;
    case 'pesaje':
      return jornada ? '' : campo('Peso (kg) *', `<input type="number" name="peso" required min="1" step="0.1" inputmode="decimal" value="${h(d.peso)}">`);
    case 'destete':
      return jornada ? '' : campo('Peso al destete (kg)', `<input type="number" name="peso" min="1" step="0.1" inputmode="decimal" value="${h(d.peso)}">`);
    case 'marcacion':
    {
      const cm = d.campo || (d.chapeta ? 'chapeta' : 'numero');
      const puedeChapeta = !a || a.sexo === 'H';
      const sel = campo('Número que se asigna', `<select name="campo">${opt('numero', 'Número consecutivo', cm)}${puedeChapeta ? opt('chapeta', 'Número de vientre (chapeta amarilla)', cm) : ''}</select>`);
      if (jornada) return sel;
      const actual = cm === 'chapeta' ? (d.chapeta ?? L.chapeta(a)) : (d.numero ?? a?.numero);
      return sel + campo('Número *', `<input name="valor" required value="${h(actual || (cm === 'numero' ? L.siguienteConsecutivo() : ''))}" autocomplete="off" inputmode="numeric">`,
        cm === 'numero' ? `Siguiente consecutivo disponible: ${L.siguienteConsecutivo()}` : '');
    }
    case 'servicio': {
      const pv = unirRef(d.padreTipo, d.padreId) || d.padre || (a ? padrePorDefecto(a) : '');
      return `${campo('Método', `<select name="metodo">${Object.entries(METODOS).map(([k, t]) => opt(k, t, d.metodo || (jornada ? 'iatf' : 'monta'))).join('')}</select>`)}
        ${campo('Toro o pajilla *', selPadre('padre', pv, 'Seleccione…', true))}
        <div class="solo-ia fila2">${campo('Protocolo', `<input name="protocolo" value="${h(d.protocolo)}" placeholder="ej. 9 días, J-Synch">`)}${campo('Inseminador', `<input name="inseminador" value="${h(d.inseminador)}">`)}</div>`;
    }
    case 'palpacion':
      if (jornada) return campo('Veterinario', `<input name="veterinario" value="${h(d.veterinario)}">`);
      return `${campo('Resultado *', `<div class="seg">${radio('resultado', 'prenada', '✔ Preñada', d.resultado, 'required')}${radio('resultado', 'vacia', '✖ Vacía', d.resultado)}</div>`)}
        <div class="solo-prenada">
          ${campo('Meses de gestación', `<input type="number" name="meses" min="0" max="9.5" step="0.5" inputmode="decimal" value="${h(d.meses)}">`, 'Con este dato se calcula la fecha probable de parto.')}
          ${campo('Padre probable', selPadre('padre', unirRef(d.padreTipo, d.padreId) || (a ? padrePorDefecto(a) : ''), 'No sé'))}
        </div>
        ${campo('Veterinario', `<input name="veterinario" value="${h(d.veterinario)}">`)}`;
    case 'traslado': {
      const actual = a ? L.fincaDe(a) : '';
      const destino = d.aFinca || S.config.fincas.find(f => f.id !== actual)?.id;
      return campo('Mover a *', selFinca('aFinca', destino, jornada ? null : actual));
    }
    case 'venta':
      return `${campo('Motivo', `<select name="motivo">${['Macho destetado', 'Descarte', 'Venta de hembra', 'Otro'].map(m => opt(m, m, d.motivo || (a?.sexo === 'M' ? 'Macho destetado' : 'Descarte'))).join('')}</select>`)}
        <div class="fila2">${campo('Peso (kg)', `<input type="number" name="peso" min="0" step="0.1" inputmode="decimal" value="${h(d.peso)}">`)}${campo('Precio por kg ($)', inputDinero('precioKg', d.precioKg))}</div>
        ${campo('Total ($)', inputDinero('total', d.total), 'Se calcula solo con peso × precio; puede cambiarlo.')}
        ${campo('Comprador', `<input name="comprador" value="${h(d.comprador)}">`)}`;
    case 'muerte':
      return campo('Causa', `<input name="causa" list="dl-causa" value="${h(d.causa)}">${datalist('dl-causa', SUGERENCIAS.muerte)}`);
    default:
      return '';
  }
}

function conectarEvento(f, tipo) {
  if (tipo === 'servicio') {
    const upd = () => { $('.solo-ia', f).hidden = $('[name=metodo]', f).value === 'monta'; };
    $('[name=metodo]', f).onchange = upd;
    upd();
  }
  if (tipo === 'palpacion' && $('.solo-prenada', f)) {
    const upd = () => { $('.solo-prenada', f).hidden = $('[name=resultado]:checked', f)?.value !== 'prenada'; };
    $$('[name=resultado]', f).forEach(r => (r.onchange = upd));
    upd();
  }
  if (tipo === 'marcacion' && $('[name=valor]', f)) {
    const a = S.animales.get(f.dataset.animal);
    $('[name=campo]', f).onchange = e => {
      const v = $('[name=valor]', f);
      v.value = e.target.value === 'chapeta' ? L.chapeta(a) : (a?.numero || L.siguienteConsecutivo());
      const ayuda = v.parentElement.querySelector('small');
      if (ayuda) ayuda.textContent = e.target.value === 'numero' ? `Siguiente consecutivo disponible: ${L.siguienteConsecutivo()}` : 'Número del arete amarillo.';
    };
  }
  if (tipo === 'venta') {
    const p = $('[name=peso]', f), k = $('[name=precioKg]', f), t = $('[name=total]', f);
    const calc = () => { if (p.value && dinero(k.value)) t.value = miles(Number(p.value) * dinero(k.value)); };
    p.oninput = calc; k.oninput = calc;
  }
}

function leerDatos(tipo, o, a) {
  switch (tipo) {
    case 'vacuna': case 'purga': case 'vitamina': return { producto: o.producto, dosis: o.dosis, lote: o.lote };
    case 'tratamiento': return { diagnostico: o.diagnostico, producto: o.producto, dosis: o.dosis };
    case 'pesaje': case 'destete': return { peso: num(o.peso) };
    case 'marcacion': return o.campo === 'chapeta' ? { campo: 'chapeta', chapeta: o.valor } : { campo: 'numero', numero: o.valor };
    case 'servicio': return { metodo: o.metodo, ...partirRef(o.padre), protocolo: o.metodo === 'monta' ? '' : o.protocolo, inseminador: o.metodo === 'monta' ? '' : o.inseminador };
    case 'palpacion': {
      const pren = o.resultado === 'prenada';
      return { resultado: o.resultado, meses: pren ? num(o.meses) : '', ...(pren ? partirRef(o.padre) : {}), veterinario: o.veterinario };
    }
    case 'traslado': return { deFinca: L.fincaDe(a), aFinca: o.aFinca };
    case 'venta': return { motivo: o.motivo, peso: num(o.peso), precioKg: dinero(o.precioKg), total: dinero(o.total) || Math.round(Number(o.peso) * (dinero(o.precioKg) || 0)) || '', comprador: o.comprador };
    case 'muerte': return { causa: o.causa };
    default: return {};
  }
}

async function efectos(e) {
  if (e.tipo !== 'marcacion') return;
  const a = S.animales.get(e.animalId);
  if (!a) return;
  if (e.datos.chapeta && a.sexo === 'H' && a.chapeta !== e.datos.chapeta) { a.chapeta = e.datos.chapeta; await guardarAnimal(a); }
  else if (e.datos.numero && a.numero !== e.datos.numero) { a.numero = e.datos.numero; await guardarAnimal(a); }
}

function formEvento(a, tipo = null, ev = null) {
  if (!tipo) {
    modal({
      titulo: `Registrar · ${L.etiqueta(a)}`, soloCerrar: true,
      cuerpo: `<div class="rejilla-tipos">${tiposPara(a).map(([k, t]) => `<button type="button" class="tipo" data-t="${k}"><span>${t.ico}</span>${t.t}</button>`).join('')}</div>`,
      alAbrir: f => $$('[data-t]', f).forEach(b => (b.onclick = () => (b.dataset.t === 'parto' ? formParto(a) : formEvento(a, b.dataset.t)))),
    });
    return;
  }
  const T = TIPOS[tipo];
  const d = ev?.datos || {};
  modal({
    titulo: `${T.ico} ${T.t}${ev ? ' (editar)' : ''}`,
    cuerpo: `<p class="sub">${h(L.etiqueta(a))} · ${h(L.nombreFinca(L.fincaDe(a)))}</p>
      ${campo('Fecha *', `<input type="date" name="fecha" required value="${h(ev?.fecha || hoy())}">`)}
      ${camposEvento(tipo, a, d)}
      ${campo('Notas', `<textarea name="notas" rows="2">${h(ev?.notas)}</textarea>`)}`,
    alAbrir: f => { f.dataset.animal = a.id; conectarEvento(f, tipo); },
    alGuardar: async f => {
      const o = leer(f);
      const datos = leerDatos(tipo, o, a);
      if (tipo === 'traslado' && ev) datos.deFinca = d.deFinca;
      if (tipo === 'servicio' && datos.padreTipo === 'toro' && L.consanguineo(a, datos.padreId)
        && !confirm(`Ojo: ${L.etiqueta(S.animales.get(datos.padreId))} es pariente directo de ${L.etiqueta(a)} (padre, hijo o medio hermano). ¿Guardar de todas formas?`)) return false;
      if (tipo === 'muerte' || tipo === 'venta') {
        if (!ev && !confirm(`${L.etiqueta(a)} quedará como ${tipo === 'muerte' ? 'muerto' : 'vendido'} y saldrá del inventario activo. ¿Continuar?`)) return false;
      }
      if (tipo === 'marcacion' && !confirmarNumeros(datos.numero, datos.chapeta, a.id)) return false;
      const nuevo = { ...(ev || {}), animalId: a.id, tipo, fecha: o.fecha, datos, notas: o.notas };
      await guardarEvento(nuevo);
      await efectos(nuevo);
      toast(`${T.t}: guardado`);
      dlg.close();
      render();
      return false;
    },
  });
}

function formParto(madre) {
  if (!madre) return;
  const r = L.repro(madre);
  const pv = r?.padre ? unirRef(r.padre.tipo, r.padre.id) : padrePorDefecto(madre);
  modal({
    titulo: `🍼 Parto de ${L.etiqueta(madre)}`, boton: 'Registrar parto',
    cuerpo: `
      ${r?.fpp ? `<p class="sub">Fecha probable era ${fmt(r.fpp)}.</p>` : ''}
      ${campo('Fecha del parto *', `<input type="date" name="fecha" required value="${hoy()}" max="${hoy()}">`)}
      ${campo('Sexo de la cría *', `<div class="seg">${radio('sexo', 'H', '♀ Hembra', '', 'required')}${radio('sexo', 'M', '♂ Macho', '')}</div>`)}
      <div class="fila2">${campo('Peso al nacer (kg)', '<input type="number" name="peso" min="0" step="0.1" inputmode="decimal">')}${campo('Número consecutivo', '<input name="numero" autocomplete="off" inputmode="numeric">', `Si ya lo tiene. Siguiente: <button type="button" class="enlace" id="usar-consec">${L.siguienteConsecutivo()}</button>`)}</div>
      ${campo('Padre', selPadre('padre', pv), 'Se llenó con el servicio o la palpación registrada. Cámbielo si no es correcto.')}
      <div class="fila2">${campo('Dificultad', `<select name="dificultad">${['Normal', 'Asistido', 'Cesárea'].map(x => opt(x, x)).join('')}</select>`)}${campo('Color', `<input name="color" list="dl-color2">${datalist('dl-color2', valoresUsados('color', []))}`)}</div>
      <label class="check"><input type="checkbox" name="muerta"> La cría nació muerta</label>
      ${campo('Notas', '<textarea name="notas" rows="2"></textarea>')}
      ${campo('Foto de la cría', '<input type="file" name="foto" accept="image/*">')}`,
    alAbrir: f => {
      $('#usar-consec', f).onclick = e => { e.preventDefault(); $('[name=numero]', f).value = L.siguienteConsecutivo(); };
    },
    alGuardar: async f => {
      const o = leer(f);
      if (!confirmarNumeros(o.numero, '', null)) return false;
      const cria = await guardarAnimal({
        numero: o.numero, nombre: '', sexo: o.sexo, fechaNac: o.fecha, pesoNac: num(o.peso),
        madreId: madre.id, ...partirRef(o.padre), fincaId: L.fincaDe(madre), origen: 'nacido',
        raza: madre.raza || '', color: o.color, hierro: '', notas: '',
      });
      const lista = [{ animalId: madre.id, tipo: 'parto', fecha: o.fecha, datos: { criaId: cria.id, sexo: o.sexo, peso: num(o.peso), dificultad: o.dificultad, muerta: o.muerta }, notas: o.notas }];
      if (o.muerta) lista.push({ animalId: cria.id, tipo: 'muerte', fecha: o.fecha, datos: { causa: 'Nació muerta' }, notas: '' });
      await guardarEventos(lista);
      const file = $('[name=foto]', f)?.files?.[0];
      if (file) { try { await agregarFoto(cria.id, file); } catch (e) { toast('La foto no se pudo guardar: ' + e.message, 'error'); } }
      toast('Parto registrado y cría agregada');
      dlg.close();
      render();
      return false;
    },
  });
}

/* =================== JORNADA =================== */
const J = { tipo: 'vacuna', fecha: hoy(), finca: '', cat: '', sexo: '', q: '', sel: new Set(), val: new Map(), comunes: {}, soloSel: false };
const TIPOS_JORNADA = ['vacuna', 'purga', 'vitamina', 'descorne', 'tratamiento', 'palpacion', 'servicio', 'pesaje', 'destete', 'marcacion', 'traslado', 'nota'];
const POR_ANIMAL = ['palpacion', 'pesaje', 'destete', 'marcacion'];

function irAJornada({ tipo, datos = {}, ids = [] }) {
  Object.assign(J, { tipo, comunes: { ...datos }, sel: new Set(ids), val: new Map(), finca: '', cat: '', sexo: '', q: '', soloSel: ids.length > 0 });
  location.hash = '#/jornada';
}

function aplicaJornada(a) {
  const cat = L.categoria(a);
  if (J.tipo === 'palpacion' || J.tipo === 'servicio') return ['Vaca', 'Novilla de vientre', 'Novilla de levante'].includes(cat);
  if (J.tipo === 'destete') return !L.ultimo(a.id, 'destete') && ['Ternera', 'Ternero'].includes(cat);
  if (J.tipo === 'marcacion' && campoMarca() === 'chapeta') return a.sexo === 'H';
  return true;
}

const campoMarca = () => (J.comunes.campo === 'chapeta' ? 'chapeta' : 'numero');

function entradaJornada(a) {
  const v = J.val.get(a.id) || {};
  if (J.tipo === 'palpacion') {
    return `<div class="j-entrada">
      <div class="seg seg-chico">${radio('res-' + a.id, 'P', 'Preñada', v.res, 'data-k="res"')}${radio('res-' + a.id, 'V', 'Vacía', v.res, 'data-k="res"')}</div>
      <input type="number" data-k="meses" placeholder="meses" min="0" max="9.5" step="0.5" inputmode="decimal" value="${h(v.meses)}" ${v.res === 'P' ? '' : 'hidden'}>
    </div>`;
  }
  if (J.tipo === 'marcacion') {
    const ch = campoMarca() === 'chapeta';
    const actual = ch ? L.chapeta(a) : a.numero;
    return `<div class="j-entrada"><input data-k="x" placeholder="${ch ? 'Chapeta de vientre' : 'Número consecutivo'}${actual ? ` (hoy: ${h(actual)})` : ''}" value="${h(v.x)}" autocomplete="off" inputmode="numeric"></div>`;
  }
  return `<div class="j-entrada"><input type="number" data-k="x" placeholder="Peso en kg" min="0" step="0.1" inputmode="decimal" value="${h(v.x)}"></div>`;
}

function filaJornada(a) {
  const sel = J.sel.has(a.id);
  const r = a.sexo === 'H' ? L.repro(a) : null;
  return `<div class="fila-j ${sel ? 'sel' : ''}" data-id="${a.id}">
    <label class="j-check"><input type="checkbox" ${sel ? 'checked' : ''}>${mini(a)}<span class="fila-txt"><b>${h(L.etiqueta(a))}</b><span>${L.categoria(a)} · ${L.textoEdad(a)} · ${h(L.nombreFinca(L.fincaDe(a)))}</span></span>${r ? chipRepro(r, true) : ''}</label>
    ${sel && POR_ANIMAL.includes(J.tipo) ? entradaJornada(a) : ''}
  </div>`;
}

function vJornada() {
  setTitulo('Jornada de trabajo');
  vista.innerHTML = `
    <p class="intro">Registre la misma actividad para muchos animales a la vez: vacunación, purga, palpación, pesaje, marcación…</p>
    <div class="card">
      ${campo('Actividad', `<select id="j-tipo">${TIPOS_JORNADA.map(k => opt(k, TIPOS[k].ico + ' ' + TIPOS[k].t, J.tipo)).join('')}</select>`)}
      <form id="j-form" novalidate>
        ${campo('Fecha *', `<input type="date" name="fecha" value="${h(J.fecha)}" required>`)}
        ${camposEvento(J.tipo, null, J.comunes, true)}
        ${campo('Notas', `<input name="notas" value="${h(J.comunes.notas || '')}">`)}
      </form>
      ${POR_ANIMAL.includes(J.tipo) ? '<p class="ayuda">Marque cada animal y escriba su dato en la lista.</p>' : ''}
    </div>
    <div class="buscador"><input type="search" id="j-q" placeholder="🔎 Buscar consecutivo, vientre o nombre" value="${h(J.q)}" autocomplete="off"></div>
    <div class="chips" id="j-fincas">${chip('', 'Todas las fincas', J.finca)}${S.config.fincas.map(f => chip(f.id, f.nombre, J.finca)).join('')}</div>
    <div class="filtros">
      <select id="j-cat" aria-label="Categoría"><option value="">Todas las categorías</option>${L.CATEGORIAS.map(c => opt(c, c, J.cat)).join('')}</select>
      <select id="j-sexo" aria-label="Sexo">${opt('', 'Hembras y machos', J.sexo)}${opt('H', 'Hembras', J.sexo)}${opt('M', 'Machos', J.sexo)}</select>
    </div>
    <div class="barra-sel">
      <button type="button" class="btn btn-chico" id="j-todos">Marcar los de la lista</button>
      <button type="button" class="btn btn-chico" id="j-ninguno">Desmarcar todos</button>
      <label class="check"><input type="checkbox" id="j-solo" ${J.soloSel ? 'checked' : ''}> Ver solo marcados</label>
      ${J.tipo === 'marcacion' ? '<button type="button" class="btn btn-chico" id="j-seguidos">Numerar seguidos</button>' : ''}
    </div>
    <div id="j-lista" class="lista"></div>
    <div class="pie-fijo"><button type="button" class="btn btn-primario btn-ancho" id="j-guardar"></button></div>`;

  const form = $('#j-form');
  conectarEvento(form, J.tipo);
  form.oninput = () => { const o = leer(form); J.fecha = o.fecha; J.comunes = o; };
  form.onchange = e => {
    form.oninput();
    if (e.target.name === 'campo') { J.val = new Map(); pintar(); actualizarSeguidos(); }
  };
  const actualizarSeguidos = () => {
    const b = $('#j-seguidos');
    if (b) b.hidden = campoMarca() !== 'numero';
  };
  actualizarSeguidos();
  $('#j-seguidos') && ($('#j-seguidos').onclick = () => {
    // Pone consecutivos seguidos a los animales marcados que no tienen número, en el orden de la lista
    let n = Number(L.siguienteConsecutivo());
    const usados = new Set([...J.val.values()].map(v => v.x).filter(Boolean));
    let puestos = 0;
    for (const a of visibles()) {
      if (!J.sel.has(a.id) || a.numero || J.val.get(a.id)?.x) continue;
      while (usados.has(String(n))) n++;
      J.val.set(a.id, { x: String(n) });
      usados.add(String(n));
      n++; puestos++;
    }
    toast(puestos ? `Se asignaron ${puestos} consecutivos` : 'Marque animales sin número para numerarlos', puestos ? 'ok' : 'error');
    pintar();
  });

  const visibles = () => {
    const q = J.q.toLowerCase();
    return L.lista().filter(a => L.activo(a) &&
      (!J.finca || L.fincaDe(a) === J.finca) && (!J.cat || L.categoria(a) === J.cat) && (!J.sexo || a.sexo === J.sexo) &&
      L.coincide(a, q) &&
      (!J.soloSel || J.sel.has(a.id)) && aplicaJornada(a)).sort(L.porNumero);
  };
  const contar = () => { const n = J.sel.size; $('#j-guardar').textContent = n ? `Guardar para ${n} animal${n === 1 ? '' : 'es'}` : 'Marque los animales'; };
  const pintar = () => {
    const l = visibles();
    $('#j-lista').innerHTML = l.length ? l.map(filaJornada).join('') : '<p class="vacio">No hay animales con estos filtros.</p>';
    contar();
  };

  $('#j-tipo').onchange = e => { J.tipo = e.target.value; J.comunes = {}; J.val = new Map(); render(); };
  $('#j-q').oninput = e => { J.q = e.target.value; pintar(); };
  $$('#j-fincas .chip').forEach(b => (b.onclick = () => { J.finca = b.dataset.v; $$('#j-fincas .chip').forEach(x => x.classList.toggle('on', x === b)); pintar(); }));
  $('#j-cat').onchange = e => { J.cat = e.target.value; pintar(); };
  $('#j-sexo').onchange = e => { J.sexo = e.target.value; pintar(); };
  $('#j-solo').onchange = e => { J.soloSel = e.target.checked; pintar(); };
  $('#j-todos').onclick = () => { visibles().forEach(a => J.sel.add(a.id)); pintar(); };
  $('#j-ninguno').onclick = () => { J.sel.clear(); pintar(); };

  const lista = $('#j-lista');
  lista.addEventListener('change', e => {
    const filaEl = e.target.closest('.fila-j');
    if (!filaEl) return;
    const id = filaEl.dataset.id;
    if (e.target.matches('.j-check input')) {
      e.target.checked ? J.sel.add(id) : J.sel.delete(id);
      filaEl.outerHTML = filaJornada(S.animales.get(id));
      contar();
      if (e.target.checked && POR_ANIMAL.includes(J.tipo)) $(`.fila-j[data-id="${id}"] .j-entrada input:not([type=radio])`)?.focus();
    }
  });
  lista.addEventListener('input', e => {
    const k = e.target.dataset.k;
    if (!k) return;
    const id = e.target.closest('.fila-j').dataset.id;
    const v = J.val.get(id) || {};
    v[k] = e.target.value;
    J.val.set(id, v);
    if (k === 'res') {
      const m = $(`.fila-j[data-id="${id}"] [data-k=meses]`);
      if (m) { m.hidden = v.res !== 'P'; if (v.res === 'P') m.focus(); }
    }
  });
  $('#j-guardar').onclick = guardarJornada;
  pintar();
}

async function guardarJornada() {
  const form = $('#j-form');
  if (!form.checkValidity()) { form.reportValidity(); return; }
  const o = leer(form);
  const ids = [...J.sel].filter(id => S.animales.has(id));
  if (!ids.length) { toast('Marque al menos un animal', 'error'); return; }
  const lista = [];
  const avisos = [];
  let omitidos = 0;
  for (const id of ids) {
    const a = S.animales.get(id);
    let datos;
    if (POR_ANIMAL.includes(J.tipo)) {
      const v = J.val.get(id) || {};
      if (J.tipo === 'palpacion') {
        if (!v.res) { omitidos++; continue; }
        const pren = v.res === 'P';
        datos = { resultado: pren ? 'prenada' : 'vacia', meses: pren ? num(v.meses) : '', veterinario: o.veterinario, ...(pren ? partirRef(padrePorDefecto(a)) : {}) };
      } else if (J.tipo === 'marcacion') {
        if (!v.x) { omitidos++; continue; }
        const valor = v.x.trim();
        const ch = campoMarca() === 'chapeta';
        datos = ch ? { campo: 'chapeta', chapeta: valor } : { campo: 'numero', numero: valor };
        const otro = ch ? L.chapetaRepetida(valor, id) : L.numeroRepetido(valor, id);
        if (otro && !ids.includes(otro.id)) avisos.push(`${ch ? 'la chapeta' : 'el consecutivo'} ${valor} ya es de ${L.etiqueta(otro)}`);
        if (lista.some(x => (ch ? x.datos.chapeta : x.datos.numero) === valor)) avisos.push(`${valor} está repetido en esta jornada`);
      } else {
        if (!v.x && J.tipo === 'pesaje') { omitidos++; continue; }
        datos = { peso: num(v.x) };
      }
    } else {
      datos = leerDatos(J.tipo, o, a);
      if (J.tipo === 'traslado' && L.fincaDe(a) === datos.aFinca) { omitidos++; continue; }
      if (J.tipo === 'servicio' && datos.padreTipo === 'toro' && L.consanguineo(a, datos.padreId)) avisos.push(L.etiqueta(a));
    }
    lista.push({ animalId: id, tipo: J.tipo, fecha: o.fecha, datos, notas: o.notas });
  }
  if (avisos.length) {
    const msg = J.tipo === 'marcacion'
      ? `Ojo con estos números:\n• ${avisos.join('\n• ')}\n\n¿Guardar de todas formas?`
      : `Ojo, posible consanguinidad: el toro elegido es pariente directo de ${avisos.join(', ')}. ¿Guardar de todas formas?`;
    if (!confirm(msg)) return;
  }
  if (!lista.length) { toast('No hay datos para guardar. Escriba el dato de cada animal marcado.', 'error'); return; }
  await guardarEventos(lista);
  for (const e of lista) await efectos(e);
  toast(`Guardados ${lista.length} registros${omitidos ? ` · ${omitidos} sin dato o ya en esa finca` : ''}`);
  J.sel.clear(); J.val.clear(); J.soloSel = false;
  render();
}

/* =================== PENDIENTES =================== */
const verTodo = new Set();

function vPendientes(foco) {
  setTitulo('Pendientes');
  const grupos = L.pendientes();
  vista.innerHTML = `<p class="intro">Lo que hay que hacer en la próxima visita, calculado con los registros. Toque un animal para ver su hoja de vida.</p>
    ${grupos.length ? grupos.map(g => {
      const max = verTodo.has(g.id) ? Infinity : 8;
      return `<section class="card grupo ${g.nivel}" id="g-${g.id}">
        <h3>${g.ico} ${h(g.titulo)} <span class="cuenta">${g.items.length}</span></h3>
        <p class="ayuda">${h(g.ayuda)}</p>
        <div class="lista">${g.items.slice(0, max).map(it => fila(it.a, h(it.detalle))).join('')}</div>
        ${g.items.length > max ? `<button type="button" class="btn btn-chico" data-ver="${g.id}">Ver los ${g.items.length}</button>` : ''}
        ${g.accion ? `<button type="button" class="btn btn-primario" data-acc="${g.id}">${h(g.accion.texto)}</button>` : ''}
      </section>`;
    }).join('') : '<p class="vacio">No hay pendientes. ¡Todo al día! ✔</p>'}`;
  $$('[data-ver]').forEach(b => (b.onclick = () => { verTodo.add(b.dataset.ver); render(); }));
  $$('[data-acc]').forEach(b => (b.onclick = () => {
    const g = grupos.find(x => x.id === b.dataset.acc);
    irAJornada({ tipo: g.accion.tipo, datos: g.accion.datos || {}, ids: g.items.map(i => i.a.id) });
  }));
  if (foco) requestAnimationFrame(() => document.getElementById('g-' + foco)?.scrollIntoView({ block: 'start' }));
}

/* =================== INDICADORES =================== */
function vIndicadores() {
  setTitulo('Indicadores', true);
  const I = L.indicadores();
  const fincas = [...S.config.fincas, ...(I.inventario._sin ? [{ id: '_sin', nombre: 'Sin finca' }] : [])];
  const cats = L.CATEGORIAS.filter(c => fincas.some(f => I.inventario[f.id]?.[c]));
  const maxP = Math.max(1, ...I.porPadre.map(p => p.p205 || 0));
  const mort = I.crias12 ? Math.round((I.muertas12 / I.crias12) * 100) : null;
  vista.innerHTML = `
    <div class="kpis">
      ${kpi(I.activos, 'Animales activos')}
      ${kpi(I.pctPrenez != null ? I.pctPrenez + '%' : '—', 'Preñez', `${I.prenadas} de ${I.hembrasRepro} hembras`)}
      ${kpi(I.iep ? Math.round(I.iep) + ' d' : '—', 'Intervalo entre partos', I.iep ? `${nf.format(I.iep / 30.44)} meses · ${I.nIntervalos} datos` : 'Se necesitan 2 partos por vaca')}
      ${kpi(I.epp ? nf.format(I.epp) + ' m' : '—', 'Edad al primer parto', I.epp ? `${nf.format(I.epp / 12)} años` : 'Sin datos aún')}
    </div>
    <div class="card"><h3>Inventario por finca</h3>
      ${cats.length ? `<div class="tabla-scroll"><table>
        <thead><tr><th>Categoría</th>${fincas.map(f => `<th>${h(f.nombre)}</th>`).join('')}<th>Total</th></tr></thead>
        <tbody>${cats.map(c => `<tr><td>${c}</td>${fincas.map(f => `<td>${I.inventario[f.id]?.[c] || ''}</td>`).join('')}<td><b>${fincas.reduce((s, f) => s + (I.inventario[f.id]?.[c] || 0), 0)}</b></td></tr>`).join('')}</tbody>
        <tfoot><tr><td>Total</td>${fincas.map(f => `<td>${Object.values(I.inventario[f.id] || {}).reduce((s, x) => s + x, 0)}</td>`).join('')}<td><b>${I.activos}</b></td></tr></tfoot>
      </table></div>` : '<p class="vacio">Sin animales.</p>'}
    </div>
    <div class="card"><h3>Últimos 12 meses</h3><dl class="datos">
      ${dato('Partos', I.partos12)}
      ${dato('Crías nacidas', `${I.crias12} (${I.criasH12} hembras · ${I.criasM12} machos)`)}
      ${dato('Crías muertas', `${I.muertas12}${mort != null ? ` (${mort}%)` : ''}`)}
      ${dato('Destetes', `${I.destetes12}${I.pesoDestete12 ? ` · peso promedio ${nf.format(I.pesoDestete12)} kg` : ''}`)}
      ${dato('Animales vendidos', I.ventas12)}
      ${dato('Kilos vendidos', nf.format(I.kgVendidos))}
      ${dato('Ingresos por ventas', pesos.format(I.ingresos))}
    </dl></div>
    <div class="card"><h3>Comparación por padre</h3>
      <p class="ayuda">Hijos de cada toro y de cada pajilla de IATF. El <b>peso ajustado a 205 días</b> sirve para comparar crías destetadas a distinta edad.</p>
      ${I.porPadre.length ? `<div class="tabla-scroll"><table>
        <thead><tr><th>Padre</th><th>Hijos</th><th>♀ / ♂</th><th>Peso nacer</th><th>Peso destete</th><th>Ajustado 205 d</th><th>Muertos</th></tr></thead>
        <tbody>${I.porPadre.map(p => `<tr>
          <td><a href="${p.ref.tipo === 'toro' ? '#/animal/' : '#/pajilla/'}${p.ref.id}">${h(p.ref.nombre)}</a></td>
          <td>${p.n}</td><td>${p.hembras} / ${p.machos}</td>
          <td>${p.pesoNac ? nf.format(p.pesoNac) + ' kg' : '—'}</td>
          <td>${p.pesoDest ? nf.format(p.pesoDest) + ' kg' : '—'}</td>
          <td>${p.p205 ? `<span class="barra-dato"><span style="width:${Math.round((p.p205 / maxP) * 100)}%"></span></span>${nf.format(p.p205)} kg` : '—'}</td>
          <td>${p.muertos}</td></tr>`).join('')}</tbody>
      </table></div>` : '<p class="vacio">Registre el padre de las crías para ver esta comparación.</p>'}
    </div>`;
}

/* =================== MÁS =================== */
function vMas() {
  setTitulo('Más');
  const hayEjemplo = L.lista().some(a => a.ejemplo) || [...S.pajillas.values()].some(p => p.ejemplo);
  vista.innerHTML = `
    <nav class="card menu">
      <a href="#/indicadores">📊 <span>Indicadores<small>Preñez, intervalo entre partos, comparación de toros</small></span></a>
      <a href="#/toros">🐂 <span>Toros y pajillas<small>Padrotes y pajillas de IATF</small></span></a>
      <a href="#/sinc">☁️ <span>Sincronización y respaldos<small>Nube, copia en el computador, Excel</small></span></a>
      <a href="#/ajustes">⚙️ <span>Fincas y ajustes<small>Nombres de fincas, finca de maternidad, alertas</small></span></a>
      <a href="#/ayuda">❓ <span>Ayuda e instalación<small>Cómo instalarla y usarla sin internet</small></span></a>
    </nav>
    <div class="card"><h3>Datos de ejemplo</h3>
      <p class="ayuda">Sirven para conocer la app. Quítelos antes de empezar con sus animales reales.</p>
      ${hayEjemplo ? '<button type="button" class="btn btn-peligro" id="quitar-ej">Quitar datos de ejemplo</button>' : '<button type="button" class="btn" id="cargar-ej">Cargar datos de ejemplo</button>'}
    </div>
    <p class="version">Ganadería · versión 1.0 · los datos se guardan en este equipo y se sincronizan con la nube</p>`;
  $('#quitar-ej') && ($('#quitar-ej').onclick = async () => {
    if (!confirm('¿Quitar todos los animales y pajillas de ejemplo? Sus datos reales no se tocan.')) return;
    await borrarEjemplo();
    toast('Datos de ejemplo quitados');
    render();
  });
  $('#cargar-ej') && ($('#cargar-ej').onclick = async () => { await cargarEjemplo(); toast('Datos de ejemplo cargados'); location.hash = '#/'; });
}

/* =================== TOROS Y PAJILLAS =================== */
function vToros() {
  setTitulo('Toros y pajillas', true);
  const toros = L.lista().filter(a => a.sexo === 'M' && a.esReproductor).sort(L.porNumero);
  const paj = [...S.pajillas.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
  vista.innerHTML = `
    <div class="card"><h3>Toros padrotes</h3>
      <p class="ayuda">Machos del inventario marcados como "toro reproductor".</p>
      ${toros.length ? `<div class="lista">${toros.map(t => fila(t, `${L.hijos(t).length} hijos registrados`)).join('')}</div>` : '<p class="vacio">No hay toros registrados.</p>'}
      <button type="button" class="btn" id="nuevo-toro">+ Agregar toro</button>
    </div>
    <div class="card"><h3>Pajillas de IATF</h3>
      <p class="ayuda">Toros de las pajillas de inseminación. Se eligen como padre al registrar el servicio.</p>
      ${paj.length ? `<div class="lista">${paj.map(p => `<a class="fila" href="#/pajilla/${p.id}"><span class="mini mini-vacia">🧪</span><span class="fila-txt"><b>${h(p.nombre)}</b><span>${h([p.raza, p.casa, p.codigo].filter(Boolean).join(' · '))}</span><span class="extra">${L.hijosDePajilla(p.id).length} hijos${p.dosis !== '' && p.dosis != null ? ` · ${p.dosis} dosis en el termo` : ''}</span></span></a>`).join('')}</div>` : '<p class="vacio">No hay pajillas registradas.</p>'}
      <button type="button" class="btn" id="nueva-paj">+ Agregar pajilla</button>
    </div>`;
  $('#nuevo-toro').onclick = () => formAnimal(null, { sexo: 'M', esReproductor: true, origen: 'comprado' });
  $('#nueva-paj').onclick = () => formPajilla();
}

function formPajilla(p = null) {
  const v = p || {};
  modal({
    titulo: p ? 'Editar pajilla' : 'Nueva pajilla (toro de IATF)',
    cuerpo: `${campo('Nombre del toro *', `<input name="nombre" required value="${h(v.nombre)}">`)}
      <div class="fila2">${campo('Código / registro', `<input name="codigo" value="${h(v.codigo)}">`)}${campo('Raza', `<input name="raza" value="${h(v.raza)}">`)}</div>
      <div class="fila2">${campo('Casa genética', `<input name="casa" value="${h(v.casa)}">`)}${campo('Dosis en el termo', `<input type="number" name="dosis" min="0" step="1" inputmode="numeric" value="${h(v.dosis)}">`)}</div>
      ${campo('Notas (DEPs, características)', `<textarea name="notas" rows="2">${h(v.notas)}</textarea>`)}`,
    alGuardar: async f => {
      const o = leer(f);
      const g = await guardarPajilla({ ...(p || {}), nombre: o.nombre, codigo: o.codigo, raza: o.raza, casa: o.casa, dosis: num(o.dosis), notas: o.notas });
      toast('Pajilla guardada');
      dlg.close();
      if (!p) location.hash = '#/pajilla/' + g.id; else render();
      return false;
    },
  });
}

function vPajilla(id) {
  const p = S.pajillas.get(id);
  if (!p) { setTitulo('Pajilla', true); vista.innerHTML = '<p class="vacio">Esta pajilla no existe.</p>'; return; }
  setTitulo(p.nombre, true);
  const hs = L.hijosDePajilla(id);
  const e = L.estadisticasHijos(hs);
  const servicios = [...S.eventos.values()].filter(x => x.tipo === 'servicio' && x.datos?.padreTipo === 'pajilla' && x.datos?.padreId === id);
  vista.innerHTML = `
    <div class="card"><h3>🧪 ${h(p.nombre)}</h3><dl class="datos">
      ${dato('Código', p.codigo)}${dato('Raza', p.raza)}${dato('Casa genética', p.casa)}
      ${dato('Dosis en el termo', p.dosis)}${dato('Servicios registrados', servicios.length)}${dato('Notas', p.notas)}
    </dl>
    <div class="botones"><button type="button" class="btn" id="ed-paj">✏️ Editar</button><button type="button" class="btn btn-texto peligro" id="bo-paj">Eliminar</button></div></div>
    <div class="kpis">
      ${kpi(e.n, 'Hijos', `${e.hembras} hembras · ${e.machos} machos`)}
      ${kpi(e.pesoNac ? nf.format(e.pesoNac) + ' kg' : '—', 'Peso al nacer')}
      ${kpi(e.pesoDest ? nf.format(e.pesoDest) + ' kg' : '—', 'Peso al destete')}
      ${kpi(e.p205 ? nf.format(e.p205) + ' kg' : '—', 'Ajustado 205 días')}
    </div>
    <div class="card"><h3>Hijos (${hs.length})</h3>${hs.length ? `<div class="lista">${hs.map(x => fila(x)).join('')}</div>` : '<p class="vacio">Sin hijos registrados.</p>'}</div>`;
  $('#ed-paj').onclick = () => formPajilla(p);
  $('#bo-paj').onclick = async () => {
    if (!confirm(`¿Eliminar la pajilla ${p.nombre}?${hs.length ? ` Sus ${hs.length} hijos quedarán con padre desconocido.` : ''}`)) return;
    await borrarPajilla(id);
    toast('Pajilla eliminada');
    location.hash = '#/toros';
  };
}

/* =================== AJUSTES =================== */
function vAjustes() {
  setTitulo('Fincas y ajustes', true);
  const c = S.config;
  const usadas = new Set(L.lista().flatMap(a => [a.fincaId, L.fincaDe(a)]));
  const filaFinca = (f, i) => `<div class="finca-ed" data-i="${i}">
      <input name="fn-${i}" value="${h(f.nombre)}" required aria-label="Nombre de la finca">
      <label class="check"><input type="radio" name="maternidad" value="${i}" ${f.maternidad ? 'checked' : ''}> Maternidad</label>
      ${usadas.has(f.id) ? '' : `<button type="button" class="mini-btn" data-quitar="${i}" aria-label="Quitar finca">✕</button>`}
    </div>`;
  vista.innerHTML = `
    <form id="aj" class="card" novalidate>
      <h3>General</h3>
      ${campo('Nombre de la ganadería', `<input name="nombre" value="${h(c.nombre)}" required>`)}
      <h3>Fincas</h3>
      <p class="ayuda">La finca de <b>maternidad</b> es a donde pasan las vacas próximas a parir.</p>
      <div id="fincas-ed">${c.fincas.map(filaFinca).join('')}</div>
      <button type="button" class="btn btn-chico" id="add-finca">+ Agregar finca</button>
      <h3>Alertas</h3>
      <div class="fila2">
        ${campo('Días de gestación', `<input type="number" name="diasGestacion" min="270" max="300" value="${c.diasGestacion}">`, 'Para calcular la fecha probable de parto. Brahman: 291.')}
        ${campo('Días antes del parto para mover', `<input type="number" name="diasAntesParto" min="1" value="${c.diasAntesParto}">`)}
        ${campo('Edad de destete (meses)', `<input type="number" name="edadDesteteMeses" min="3" max="14" step="0.5" value="${c.edadDesteteMeses}">`)}
        ${campo('Brucelosis desde (meses)', `<input type="number" name="brucelosisMin" min="1" max="12" value="${c.brucelosisMin}">`)}
        ${campo('Brucelosis hasta (meses)', `<input type="number" name="brucelosisMax" min="1" max="18" value="${c.brucelosisMax}">`)}
        ${campo('Aftosa cada (meses)', `<input type="number" name="aftosaMeses" min="1" max="12" value="${c.aftosaMeses}">`)}
        ${campo('Palpar después de (días)', `<input type="number" name="diasPalpar" min="20" max="120" value="${c.diasPalpar}">`)}
        ${campo('Alerta de vaca vacía (días)', `<input type="number" name="diasVaciaAlerta" min="60" max="400" value="${c.diasVaciaAlerta}">`)}
        ${campo('Novilla de vientre desde (meses)', `<input type="number" name="edadServicioMeses" min="10" max="36" value="${c.edadServicioMeses}">`)}
      </div>
      <button type="submit" class="btn btn-primario btn-ancho">Guardar ajustes</button>
    </form>
    <div class="card"><h3>Zona de peligro</h3>
      <p class="ayuda">Borra todos los animales, registros y fotos de <b>este equipo</b> (no los de la nube ni los de otros equipos). Haga un respaldo antes.</p>
      <button type="button" class="btn btn-peligro" id="borrar-todo">Borrar todos los datos</button>
    </div>`;
  let fincas = c.fincas.map(f => ({ ...f }));
  const leerFincas = () => { fincas.forEach((f, i) => { f.nombre = $(`[name=fn-${i}]`).value.trim(); }); };
  const repintar = () => {
    $('#fincas-ed').innerHTML = fincas.map(filaFinca).join('');
    $$('[data-quitar]').forEach(b => (b.onclick = () => { leerFincas(); fincas.splice(Number(b.dataset.quitar), 1); repintar(); }));
  };
  repintar();
  $('#add-finca').onclick = () => { leerFincas(); fincas.push({ id: uid(), nombre: '', maternidad: false }); repintar(); $(`[name=fn-${fincas.length - 1}]`).focus(); };
  $('#aj').onsubmit = async ev => {
    ev.preventDefault();
    const form = ev.target;
    if (!form.checkValidity()) { form.reportValidity(); return; }
    leerFincas();
    const o = leer(form);
    const mat = form.querySelector('[name=maternidad]:checked')?.value;
    fincas.forEach((f, i) => (f.maternidad = String(i) === mat));
    const nums = ['diasGestacion', 'diasAntesParto', 'edadDesteteMeses', 'brucelosisMin', 'brucelosisMax', 'aftosaMeses', 'diasPalpar', 'diasVaciaAlerta', 'edadServicioMeses'];
    const nuevo = { ...c, nombre: o.nombre, fincas };
    nums.forEach(k => (nuevo[k] = Number(o[k]) || c[k]));
    await guardarConfig(nuevo);
    toast('Ajustes guardados');
    render();
  };
  $('#borrar-todo').onclick = async () => {
    const t = prompt('Esto borra TODO lo guardado en este equipo. Para confirmar escriba BORRAR');
    if (t !== 'BORRAR') return;
    await borrarTodo();
    toast('Datos borrados');
    location.hash = '#/';
  };
}

/* =================== RESPALDO =================== */
async function hacerRespaldo(conFotos, compartir) {
  toast('Preparando respaldo…');
  const datos = await exportar(conFotos ? 'completo' : 'sinFotos');
  const nombre = `respaldo-${slug(S.config.nombre)}-${hoy()}.json`;
  const blob = new Blob([JSON.stringify(datos)], { type: 'application/json' });
  if (compartir) {
    const file = new File([blob], nombre, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Respaldo de la ganadería' }); }
      catch (e) { if (e.name === 'AbortError') return; descargar(blob, nombre); }
    } else descargar(blob, nombre);
  } else descargar(blob, nombre);
  await guardarMeta('ultimoRespaldo', new Date().toISOString());
  toast('Respaldo listo');
  render();
}

function csv(filas) {
  return '﻿' + filas.map(f => f.map(v => {
    const s = String(v ?? '');
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(';')).join('\r\n');
}

function exportarInventario() {
  const filas = [['Consecutivo', 'Número de vientre (chapeta)', 'Nombre', 'Sexo', 'Categoría', 'Fecha nacimiento', 'Edad (meses)', 'Raza', 'Color', 'Hierro', 'Finca', 'Estado', 'Estado reproductivo', 'Fecha probable parto', 'Madre', 'Padre', 'Partos', 'Último peso (kg)', 'Notas']];
  for (const a of L.lista().sort(L.porNumero)) {
    const r = a.sexo === 'H' ? L.repro(a) : null;
    const m = L.edadMeses(a);
    filas.push([a.numero, L.chapeta(a), a.nombre, a.sexo === 'H' ? 'Hembra' : 'Macho', L.categoria(a), a.fechaNac ? fmt(a.fechaNac) : '', m != null ? Math.floor(m) : '',
      a.raza, a.color, a.hierro, L.nombreFinca(L.fincaDe(a)), L.ESTADOS[L.estadoDe(a)], r?.estado || '', r?.fpp ? fmt(r.fpp) : '',
      a.madreId ? L.etiqueta(S.animales.get(a.madreId)) : '', L.padreDe(a)?.nombre || '', a.sexo === 'H' ? L.totalPartos(a) : '', L.ultimoPeso(a)?.peso || '', a.notas]);
  }
  descargar(new Blob([csv(filas)], { type: 'text/csv;charset=utf-8' }), `inventario-${slug(S.config.nombre)}-${hoy()}.csv`);
}

function exportarRegistros() {
  const filas = [['Fecha', 'Consecutivo', 'Vientre', 'Animal', 'Finca actual', 'Actividad', 'Detalle', 'Notas']];
  const evs = [...S.eventos.values()].sort((x, y) => x.fecha.localeCompare(y.fecha));
  const tmp = document.createElement('div');
  for (const e of evs) {
    const a = S.animales.get(e.animalId);
    if (!a) continue;
    tmp.innerHTML = resumenEvento(e);
    filas.push([fmt(e.fecha), a.numero, L.chapeta(a), L.etiqueta(a), L.nombreFinca(L.fincaDe(a)), TIPOS[e.tipo]?.t || e.tipo, tmp.textContent, e.notas]);
  }
  descargar(new Blob([csv(filas)], { type: 'text/csv;charset=utf-8' }), `registros-${slug(S.config.nombre)}-${hoy()}.csv`);
}

function claveNube() {
  const e = nube.estado;
  return [e.usuario?.email, e.sincronizando, e.pendientes, e.ultima, e.error, e.enLinea, meta('nubeConectada')].join('|');
}

function textoHace(iso) {
  if (!iso) return 'nunca';
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  if (min < 48 * 60) return `hace ${Math.round(min / 60)} h`;
  return `el ${fmt(iso.slice(0, 10))}`;
}

function pintarIndicador() {
  const b = $('#estado-nube');
  if (!b) return;
  const e = nube.estado;
  if (!e.configurada) { b.hidden = true; return; }
  b.hidden = false;
  let txt, cls, tit;
  if (!meta('nubeConectada') || !e.usuario) { txt = '☁︎ Conectar'; cls = 'apagado'; tit = 'Este equipo no está conectado a la nube'; }
  else if (e.sincronizando) { txt = '⟳'; cls = 'girando'; tit = 'Sincronizando…'; }
  else if (e.error) { txt = '⚠'; cls = 'error'; tit = e.error; }
  else if (!e.enLinea) { txt = e.pendientes ? `☁︎ ${e.pendientes}` : '☁︎'; cls = 'apagado'; tit = `Sin señal${e.pendientes ? ` · ${e.pendientes} cambios por subir` : ''}`; }
  else if (e.pendientes) { txt = `↑ ${e.pendientes}`; cls = 'pendiente'; tit = `${e.pendientes} cambios por subir`; }
  else { txt = '☁︎ ✓'; cls = 'ok'; tit = `Sincronizado ${textoHace(e.ultima)}`; }
  b.textContent = txt;
  b.className = 'estado-nube ' + cls;
  b.title = tit;
  b.setAttribute('aria-label', tit);
}

let claveSinc = '';
async function vSinc() {
  setTitulo('Sincronización y respaldos', true);
  const e = nube.estado;
  claveSinc = claveNube();
  const rol = meta('rol') || (esPC() ? '' : 'campo');
  const conectada = meta('nubeConectada') && e.usuario;
  const ur = meta('ultimoRespaldo');

  let tarjetaNube;
  if (!e.configurada) {
    tarjetaNube = `<p>La sincronización todavía no está activada. Se activa una sola vez creando el proyecto de Firebase (Google) y poniendo sus datos en <code>nube-config.js</code>. Mientras tanto, cada equipo guarda sus propios datos y se pueden pasar con respaldos.</p>`;
  } else if (!conectada) {
    tarjetaNube = `<p>Conecte este equipo con una cuenta de Google autorizada. Desde ese momento los cambios se suben y se bajan solos cada vez que haya internet.</p>
      ${e.enLinea ? '' : '<p class="aviso">Este equipo no tiene internet ahora. Conéctelo cuando tenga señal.</p>'}
      ${e.error ? `<p class="aviso aviso-error">${h(e.error)}</p>` : ''}
      <button type="button" class="btn btn-primario btn-ancho" id="nube-conectar" ${e.enLinea ? '' : 'disabled'}>Conectar con Google</button>`;
  } else {
    tarjetaNube = `<dl class="datos">
        ${dato('Cuenta', e.usuario.email)}
        ${dato('Estado', e.sincronizando ? 'Sincronizando…' : !e.enLinea ? 'Sin internet (se sincroniza al volver la señal)' : e.error ? 'Con error' : 'Al día')}
        ${dato('Última sincronización', textoHace(e.ultima))}
        ${dato('Cambios por subir', String(e.pendientes))}
      </dl>
      ${e.error ? `<p class="aviso aviso-error">${h(e.error)}</p>` : ''}
      <div class="botones-col">
        <button type="button" class="btn btn-primario" id="nube-sinc" ${e.enLinea && !e.sincronizando ? '' : 'disabled'}>⟳ Sincronizar ahora</button>
        <button type="button" class="btn btn-texto" id="nube-salir">Desconectar este equipo</button>
      </div>`;
  }

  vista.innerHTML = `
    <div class="sinc-grid">
    <div class="card"><h3>🖥️ Este equipo</h3>
      <p class="ayuda">El <b>computador principal</b> es el programa general: guarda todas las fotos en grande y hace el respaldo automático en una carpeta. Los celulares son el apoyo para registrar en la finca.</p>
      <div class="seg">${radio('rol', 'principal', '💻 Computador principal', rol)}${radio('rol', 'campo', '📱 Celular de campo', rol)}</div>
    </div>

    <div class="card"><h3>☁️ Sincronización entre equipos</h3>${tarjetaNube}</div>

    ${rol === 'principal' ? `<div class="card" id="tarjeta-carpeta"><h3>💻 Respaldo automático en el computador</h3><p class="sub">Revisando…</p></div>` : ''}

    <div class="card"><h3>💾 Respaldo en un archivo</h3>
      <p class="ayuda">Una copia completa en un archivo, para guardarla en WhatsApp, el correo o una memoria USB.</p>
      <p class="sub">Último respaldo en archivo: <b>${ur ? fmt(ur.slice(0, 10)) : 'nunca'}</b></p>
      <label class="check"><input type="checkbox" id="con-fotos" checked> Incluir fotos (el archivo queda más pesado)</label>
      <div class="botones-col">
        <button type="button" class="btn" id="resp-compartir">📤 Hacer respaldo y compartir</button>
        <button type="button" class="btn" id="resp-descargar">⬇️ Hacer respaldo y guardarlo en este equipo</button>
      </div>
    </div>

    <div class="card"><h3>📥 Cargar un respaldo</h3>
      <p class="ayuda">Une los datos del archivo con los de este equipo. Si un mismo registro cambió en los dos, queda la versión más reciente.</p>
      <input type="file" id="archivo-resp" accept=".json,application/json" hidden>
      <button type="button" class="btn" id="resp-cargar">Elegir archivo de respaldo…</button>
    </div>

    <div class="card"><h3>📊 Exportar a Excel</h3>
      <p class="ayuda">Archivos .csv que se abren en Excel o Google Sheets.</p>
      <div class="botones-col">
        <button type="button" class="btn" id="csv-inv">Inventario completo</button>
        <button type="button" class="btn" id="csv-reg">Todos los registros (vacunas, partos, traslados…)</button>
      </div>
    </div>

    <div class="card"><h3>📱 Almacenamiento de este equipo</h3><p id="almac" class="sub">Calculando…</p></div>
    </div>`;

  $$('[name=rol]').forEach(r => (r.onchange = async () => {
    await guardarMeta('rol', r.value);
    toast(r.value === 'principal' ? 'Este equipo es el computador principal' : 'Este equipo es de campo');
    if (r.value === 'principal' && nube.estaConectada()) nube.sincronizar();
    render();
  }));
  if ($('#nube-conectar')) {
    nube.preparar();
    $('#nube-conectar').onclick = async () => {
      try { await nube.conectar(); toast('Equipo conectado a la nube'); }
      catch (err) { toast(nube.traducir(err), 'error'); }
      render();
    };
  }
  $('#nube-sinc') && ($('#nube-sinc').onclick = () => nube.sincronizar());
  $('#nube-salir') && ($('#nube-salir').onclick = async () => {
    if (!confirm('¿Desconectar este equipo de la nube? Los datos se quedan guardados aquí, pero dejan de sincronizarse.')) return;
    await nube.desconectar();
    render();
  });
  $('#resp-compartir').onclick = () => hacerRespaldo($('#con-fotos').checked, true).catch(err => toast(err.message, 'error'));
  $('#resp-descargar').onclick = () => hacerRespaldo($('#con-fotos').checked, false).catch(err => toast(err.message, 'error'));
  $('#csv-inv').onclick = exportarInventario;
  $('#csv-reg').onclick = exportarRegistros;
  $('#resp-cargar').onclick = () => $('#archivo-resp').click();
  $('#archivo-resp').onchange = async ev => {
    const file = ev.target.files[0];
    if (!file) return;
    try {
      toast('Cargando respaldo…');
      const r = await importar(JSON.parse(await file.text()));
      toast(`Listo: ${r.nuevos} registros nuevos, ${r.actualizados} actualizados, ${r.iguales} sin cambios`);
      render();
    } catch (err) { toast('No se pudo cargar: ' + err.message, 'error'); }
    ev.target.value = '';
  };
  if (rol === 'principal') pintarCarpeta();
  try {
    const [est, pers] = await Promise.all([navigator.storage?.estimate?.(), navigator.storage?.persisted?.()]);
    const el = $('#almac');
    if (!el) return;
    const mb = x => nf.format((x || 0) / 1048576);
    el.innerHTML = `${est ? `Usando ${mb(est.usage)} MB de ${mb(est.quota)} MB disponibles.` : ''} ${pers ? '✔ El navegador no borrará estos datos.' : '⚠️ Instale la app para que el navegador no borre los datos.'}`;
  } catch { /* no disponible */ }
}

async function pintarCarpeta() {
  const el = $('#tarjeta-carpeta');
  if (!el) return;
  const c = await carpeta.estadoCarpeta();
  let cuerpo;
  if (!c.disponible) {
    cuerpo = '<p>Esta función está disponible en <b>Chrome o Edge</b> del computador (con la app instalada).</p>';
  } else if (!c.conectada) {
    cuerpo = `<p>Elija una carpeta del computador. La app guardará ahí un respaldo cada día y una copia de cada foto, sin que tenga que hacer nada.</p>
      <p class="ayuda">💡 Si elige una carpeta dentro de <b>Google Drive</b> (con "Google Drive para computadoras" instalado), los respaldos también quedan en Google Drive.</p>
      <button type="button" class="btn btn-primario btn-ancho" id="carp-elegir">📁 Elegir carpeta de respaldos</button>`;
  } else if (c.permiso !== 'granted') {
    cuerpo = `<p>Carpeta: <b>${h(c.nombre)}</b></p>
      <p class="aviso">El navegador pide confirmar el permiso para seguir guardando respaldos en esta carpeta.</p>
      <div class="botones-col">
        <button type="button" class="btn btn-primario" id="carp-reactivar">Permitir y respaldar ahora</button>
        <button type="button" class="btn btn-texto" id="carp-elegir">Elegir otra carpeta</button>
      </div>`;
  } else {
    cuerpo = `<dl class="datos">${dato('Carpeta', c.nombre)}${dato('Último respaldo', textoHace(c.ultimo))}${dato('Se guardan', 'un archivo por día (últimos 60) y todas las fotos')}</dl>
      <div class="botones-col">
        <button type="button" class="btn" id="carp-ahora">💾 Respaldar ahora</button>
        <button type="button" class="btn" id="carp-restaurar">♻️ Restaurar el último respaldo de la carpeta</button>
        <button type="button" class="btn btn-texto" id="carp-elegir">Elegir otra carpeta</button>
      </div>`;
  }
  el.innerHTML = `<h3>💻 Respaldo automático en el computador</h3>${cuerpo}`;
  $('#carp-elegir') && ($('#carp-elegir').onclick = async () => {
    try { await carpeta.elegirCarpeta(); toast('Carpeta elegida y primer respaldo guardado'); }
    catch (err) { if (err.name !== 'AbortError') toast('No se pudo usar la carpeta: ' + err.message, 'error'); }
    pintarCarpeta();
  });
  $('#carp-reactivar') && ($('#carp-reactivar').onclick = async () => {
    try { if (await carpeta.reactivar()) toast('Respaldo guardado'); } catch (err) { toast(err.message, 'error'); }
    pintarCarpeta();
  });
  $('#carp-ahora') && ($('#carp-ahora').onclick = async () => {
    try { toast('Guardando respaldo…'); if (await carpeta.respaldarEnCarpeta()) toast('Respaldo guardado en la carpeta'); }
    catch (err) { toast(err.message, 'error'); }
    pintarCarpeta();
  });
  $('#carp-restaurar') && ($('#carp-restaurar').onclick = async () => {
    if (!confirm('¿Cargar el último respaldo de la carpeta? Se une con los datos de este equipo; no se borra nada.')) return;
    try {
      const r = await carpeta.restaurarDeCarpeta();
      toast(`${r.archivo}: ${r.nuevos} nuevos, ${r.actualizados} actualizados`);
      render();
    } catch (err) { toast(err.message, 'error'); }
  });
}

/* =================== AYUDA =================== */
function vAyuda() {
  setTitulo('Ayuda', true);
  vista.innerHTML = `
    <div class="card texto"><h3>📲 Instalar en el celular</h3>
      <p><b>Android (Chrome):</b> abra el enlace de la app con internet, toque el menú ⋮ y elija <b>"Instalar aplicación"</b> o <b>"Agregar a pantalla de inicio"</b>.</p>
      <p><b>iPhone (Safari):</b> abra el enlace, toque el botón Compartir y elija <b>"Agregar a inicio"</b>.</p>
      <p><b>Computador:</b> en Chrome o Edge, toque el ícono de instalar en la barra de direcciones.</p>
      <p>Después de instalarla, <b>funciona sin internet</b>. Solo necesita señal para sincronizar con los otros equipos.</p>
    </div>
    <div class="card texto"><h3>🐄 Cómo empezar</h3>
      <p>1. Revise los nombres de las fincas en <b>Más → Fincas y ajustes</b>.</p>
      <p>2. Agregue los toros padrotes y las pajillas en <b>Más → Toros y pajillas</b>.</p>
      <p>3. Agregue las vacas. Para las que ya parieron, escriba cuántos partos tenían antes.</p>
      <p>4. Agregue las crías eligiendo su madre y su padre. Así se arma la genealogía sola.</p>
    </div>
    <div class="card texto"><h3>🧰 En la visita mensual</h3>
      <p>Revise <b>Pendientes</b>: ahí sale qué vacas pasar a la finca de maternidad, a quién vacunar, palpar o destetar.</p>
      <p>Use <b>Jornada</b> para registrar lo mismo a muchos animales: vacuna, purga, vitaminas, descorne, palpación, pesaje o marcación.</p>
      <p>Cuando una vaca para, use <b>Registrar parto</b>. La cría se crea sola con su madre y su padre.</p>
    </div>
    <div class="card texto"><h3>💻 El computador y los celulares</h3>
      <p>El <b>computador principal</b> es el programa general: ahí se ve todo en grande (tabla de inventario, indicadores), se guardan las fotos y se hace el respaldo automático en una carpeta.</p>
      <p>Los <b>celulares</b> son el apoyo en la finca: se registra sin señal y, cuando vuelve el internet, los cambios se suben solos y llegan al computador.</p>
      <p>Cada equipo se conecta una vez en <b>Más → Sincronización y respaldos</b> con una cuenta de Google autorizada. Si dos personas cambian el mismo dato, queda el cambio más reciente.</p>
    </div>
    <div class="card texto"><h3>📋 Cálculos</h3>
      <p>La <b>fecha probable de parto</b> se calcula con los días de gestación de <b>Fincas y ajustes</b> (${L.gestacion()} días), desde los meses de la palpación o desde la fecha del servicio.</p>
      <p>La <b>categoría</b> (ternera, novilla, vaca…) se calcula sola con la edad, el destete y los partos.</p>
    </div>`;
}

/* =================== arranque =================== */
function registrarSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  let usar = !local;
  try { usar ||= localStorage.getItem('sw') === '1'; } catch { /* nada */ }
  if (!usar) return;
  navigator.serviceWorker.register('./sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          toast('Hay una versión nueva de la app', 'ok', { texto: 'Actualizar', fn: () => nw.postMessage('activar') });
        }
      });
    });
  }).catch(e => console.warn('Sin modo sin conexión:', e));
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recargando) { recargando = true; location.reload(); } });
}

async function iniciar() {
  $('#marca').innerHTML = LOGO;
  try {
    await cargar();
  } catch (e) {
    vista.innerHTML = `<div class="card aviso-error">No se pudo abrir la base de datos de este equipo: ${h(e.message)}</div>`;
    return;
  }
  render();
  navigator.storage?.persist?.().catch(() => {});
  registrarSW();

  $('#estado-nube').onclick = () => (location.hash = '#/sinc');
  const enSinc = () => /^#\/(sinc|respaldo)/.test(location.hash);
  nube.alCambiarEstado(() => {
    pintarIndicador();
    if (enSinc() && !dlg.open && claveNube() !== claveSinc) render();
  });
  nube.alRecibirDatos(n => {
    toast(`Llegaron ${n} cambio${n === 1 ? '' : 's'} de otro equipo`);
    if (dlg.open) dlg.addEventListener('close', render, { once: true });
    else render();
    carpeta.programar(5);
  });
  alCambiar(() => {
    nube.contarPendientes();
    nube.programar();
    carpeta.programar();
  });
  window.matchMedia('(min-width: 1000px)').addEventListener('change', render);
  await nube.iniciar();
  pintarIndicador();
  if (meta('rol') === 'principal') carpeta.respaldarEnCarpeta().catch(() => {});
}

iniciar();
