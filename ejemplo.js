// Datos de ejemplo para conocer la app. Todos quedan marcados con "ejemplo" y se pueden quitar.
import { S, uid, guardarAnimales, guardarEventos, guardarPajilla } from './datos.js';
import { hoy, sumarDias, dias } from './fechas.js';

export async function cargarEjemplo() {
  let semilla = 20261206;
  const rnd = () => {
    semilla = (semilla + 0x6d2b79f5) | 0;
    let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const ent = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const de = l => l[Math.floor(rnd() * l.length)];
  const H = hoy();
  const hace = d => sumarDias(H, -d);
  const animales = [];
  const eventos = [];
  const ev = (animalId, tipo, fecha, datos = {}, notas = '') => {
    if (fecha <= H) eventos.push({ animalId, tipo, fecha, datos, notas, ejemplo: true });
  };

  const [f1, f2, f3] = S.config.fincas.map(f => f.id);
  const pajillas = [
    { nombre: 'Brahman Rojo "Centauro"', codigo: 'BR-101', raza: 'Brahman rojo', casa: 'Genética de ejemplo', dosis: 12 },
    { nombre: 'Gyr "Faraón"', codigo: 'GY-220', raza: 'Gyr lechero', casa: 'Genética de ejemplo', dosis: 8 },
    { nombre: 'Angus Negro "Trueno"', codigo: 'AN-033', raza: 'Angus negro', casa: 'Genética de ejemplo', dosis: 15 },
  ];
  for (const p of pajillas) { p.id = uid(); p.ejemplo = true; await guardarPajilla(p); }

  const toro1 = { id: uid(), numero: 'T01', nombre: 'Capitán', sexo: 'M', esReproductor: true, raza: 'Brahman', color: 'Blanco', fechaNac: hace(5 * 365 + 40), fincaId: f1, origen: 'comprado', hierro: 'LA', ejemplo: true };
  const toro2 = { id: uid(), numero: 'T02', nombre: 'Lucero', sexo: 'M', esReproductor: true, raza: 'Gyr x Brahman', color: 'Rojo', fechaNac: hace(4 * 365 + 100), fincaId: f2, origen: 'comprado', hierro: 'LA', ejemplo: true };
  animales.push(toro1, toro2);

  const razas = ['Brahman', 'Cebú comercial', 'Gyr x Brahman', 'Brahman x Angus'];
  const colores = ['Blanca', 'Roja', 'Gris', 'Mora', 'Pinta'];
  const nombres = ['Paloma', 'Lucera', 'Canela', 'Mariposa', 'Estrella', 'Morena', 'Golondrina', 'Gaviota', 'Princesa', 'Perla', 'Tormenta', 'Azucena', 'Margarita', 'Violeta', 'Bonita', 'Chispa', 'Duquesa', 'Florida', 'Gitana', 'Linda', 'Manzana', 'Negra', 'Rosita', 'Sultana'];
  let num = 100;
  const vacas = [];

  for (let i = 0; i < 24; i++) {
    const finca = i < 10 ? f1 : i < 20 ? f2 : f3;
    const toroF = finca === f2 ? toro2 : toro1;
    const vaca = { id: uid(), numero: String(num++), nombre: nombres[i], sexo: 'H', raza: de(razas), color: de(colores), fechaNac: hace(ent(3 * 365, 9 * 365)), fincaId: finca, origen: 'nacido', partosPrevios: ent(1, 4), hierro: 'LA', chapeta: String(i + 1), ejemplo: true };
    animales.push(vaca);
    vacas.push(vaca);

    // Estado que tendrá cada vaca
    const plan = [2, 12, 20, 21, 22, 23].includes(i) ? 'termino' : i % 4 === 0 ? 'servida' : i % 7 === 3 ? 'vacia' : 'prenada';
    let diasParto, diasServ = null;
    if (plan === 'termino') { diasServ = ent(245, 278); diasParto = diasServ + ent(70, 110); }
    else if (plan === 'prenada') { diasServ = ent(60, 200); diasParto = diasServ + ent(60, 120); }
    else if (plan === 'servida') { diasParto = ent(90, 200); diasServ = ent(36, 50); }
    else { diasParto = ent(170, 320); }

    // Último parto y su cría
    const fParto = hace(diasParto);
    const iatfAnterior = rnd() < 0.4;
    const padreCria = iatfAnterior ? { padreTipo: 'pajilla', padreId: de(pajillas).id } : { padreTipo: 'toro', padreId: toroF.id };
    ev(vaca.id, 'servicio', sumarDias(fParto, -283), { metodo: iatfAnterior ? 'iatf' : 'monta', ...padreCria, protocolo: iatfAnterior ? 'Protocolo 9 días' : '' });
    ev(vaca.id, 'palpacion', sumarDias(fParto, -230), { resultado: 'prenada', meses: 2 });
    const sexo = rnd() < 0.5 ? 'H' : 'M';
    const cria = { id: uid(), numero: diasParto > 150 ? String(num++) : '', sexo, fechaNac: fParto, pesoNac: ent(26, 36), madreId: vaca.id, ...padreCria, fincaId: finca, origen: 'nacido', raza: vaca.raza, color: de(colores), hierro: diasParto > 150 ? 'LA' : '', ejemplo: true };
    animales.push(cria);
    ev(vaca.id, 'parto', fParto, { criaId: cria.id, sexo, peso: cria.pesoNac, dificultad: 'Normal' });
    if (diasParto >= 245) {
      const fDest = sumarDias(fParto, ent(235, 250));
      ev(cria.id, 'destete', fDest, { peso: ent(170, 235) });
      if (sexo === 'M' && diasParto >= 275 && rnd() < 0.75) {
        const peso = ent(185, 245), precio = ent(9200, 10500);
        ev(cria.id, 'venta', sumarDias(fDest, ent(10, 25)), { motivo: 'Macho destetado', peso, precioKg: precio, total: peso * precio, comprador: 'Feria de ganado' });
      }
    }
    if (sexo === 'H' && diasParto >= 120 && diasParto < 270 && rnd() < 0.6) ev(cria.id, 'vacuna', sumarDias(fParto, ent(100, 115)), { producto: 'Brucelosis (RB51)' });
    if (diasParto >= 160) ev(cria.id, 'marcacion', sumarDias(fParto, 150), { numero: cria.numero });

    // Reproducción después del parto
    if (diasServ) {
      const iatf = rnd() < 0.45;
      const ref = iatf ? { padreTipo: 'pajilla', padreId: de(pajillas).id } : { padreTipo: 'toro', padreId: toroF.id };
      const fServ = hace(diasServ);
      ev(vaca.id, 'servicio', fServ, { metodo: iatf ? 'iatf' : 'monta', ...ref, protocolo: iatf ? 'Protocolo 9 días' : '', inseminador: iatf ? 'Veterinario' : '' });
      if (plan !== 'servida') {
        const fPalp = sumarDias(fServ, ent(45, 60));
        ev(vaca.id, 'palpacion', fPalp, { resultado: 'prenada', meses: Math.round((dias(fServ, fPalp) / 30.44) * 2) / 2, ...ref });
      }
    } else {
      ev(vaca.id, 'palpacion', hace(ent(20, 50)), { resultado: 'vacia' });
    }
    if (finca === f3 && plan === 'termino') ev(vaca.id, 'traslado', hace(ent(5, 20)), { deFinca: f1, aFinca: f3 });
  }

  // Novillas hijas de las vacas (algunas en la misma finca de su padre, para ver la alerta)
  for (let i = 0; i < 6; i++) {
    const madre = vacas[ent(0, vacas.length - 1)];
    const deToro = i < 3;
    const nov = { id: uid(), numero: String(num++), nombre: '', sexo: 'H', raza: madre.raza, color: de(colores), fechaNac: hace(ent(330, 700)), madreId: madre.id, ...(deToro ? { padreTipo: 'toro', padreId: toro1.id } : { padreTipo: 'pajilla', padreId: de(pajillas).id }), fincaId: deToro ? f1 : f2, origen: 'nacido', hierro: 'LA', chapeta: i < 2 ? String(30 + i) : '', ejemplo: true };
    animales.push(nov);
    ev(nov.id, 'destete', sumarDias(nov.fechaNac, 240), { peso: ent(165, 215) });
    ev(nov.id, 'vacuna', sumarDias(nov.fechaNac, 110), { producto: 'Brucelosis (RB51)' });
  }

  // Sanidad general del hato
  for (const a of animales) {
    ev(a.id, 'vacuna', hace(160), { producto: 'Aftosa', lote: 'Ciclo II' }, 'Ciclo oficial ICA');
    ev(a.id, 'purga', hace(35), { producto: 'Ivermectina', dosis: '1 ml / 50 kg' });
    ev(a.id, 'vitamina', hace(35), { producto: 'ADE' });
  }
  // Los eventos con fecha anterior al nacimiento no aplican
  const nac = new Map(animales.map(a => [a.id, a.fechaNac]));
  const validos = eventos.filter(e => !nac.get(e.animalId) || e.fecha >= nac.get(e.animalId));

  await guardarAnimales(animales);
  await guardarEventos(validos);
}
