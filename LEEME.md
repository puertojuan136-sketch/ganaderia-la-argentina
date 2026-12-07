# App de inventario – Ganadería La Argentina

App web instalable (PWA) que funciona **sin internet**. Los datos (animales, registros y fotos) se guardan dentro de cada celular o computador.

## Qué hace

- **Inventario** por finca (Tocaría, El Cafeto, El Pueblo), con filtros por categoría, sexo y estado.
- **Hoja de vida** de cada animal: fotos, datos, reproducción, genealogía (madre, padre y abuelos), hijos e historial completo.
- **Padres**: toros padrotes del inventario o **pajillas de IATF**.
- **Registros**: vacunas, purgas, vitaminas, descorne, marcación, tratamientos, pesajes, servicios (monta o IATF), palpaciones, partos, abortos, destetes, traslados, ventas y muertes.
- **Jornada**: registra la misma actividad para muchos animales a la vez, como se trabaja en la visita mensual.
- **Pendientes** calculados solos: vacas por pasar a El Pueblo antes del parto, brucelosis, aftosa, palpaciones, destetes, machos por vender, riesgo de consanguinidad, vacas vacías, novillas listas y animales sin número.
- **Indicadores**: preñez, intervalo entre partos, edad al primer parto, inventario por finca, ventas y comparación de hijos por toro o pajilla (con peso ajustado a 205 días).
- **Respaldo** en un archivo que se comparte por WhatsApp o Drive y se puede cargar en otro celular (los datos se unen sin duplicarse). También exporta a Excel (CSV).

## Archivos

```
app/            ← la app (esta carpeta es la que se publica)
  index.html    estructura
  styles.css    diseño
  app.js        pantallas
  logica.js     cálculos ganaderos (categorías, preñez, pendientes, indicadores)
  datos.js      guardado en el celular, fotos, respaldo
  db.js         base de datos del navegador (IndexedDB)
  fechas.js     fechas
  ejemplo.js    datos de ejemplo
  sw.js         modo sin internet
  manifest.webmanifest, icons/   instalación en el celular
servidor.cjs    servidor solo para probar en este computador
```

## Probar en este computador

```powershell
node servidor.cjs
```

Luego abra http://localhost:5173. En `localhost` el modo sin internet viene apagado para que los cambios se vean de inmediato.

## Enlace de la app

**https://puertojuan136-sketch.github.io/ganaderia-la-argentina/**

Cada persona abre el enlace **una vez con internet**, la instala en la pantalla de inicio y desde ahí funciona sin señal. GitHub solo guarda el programa: los datos de la ganadería nunca salen del celular, salvo en los respaldos que usted mismo comparta.

Repositorio: https://github.com/puertojuan136-sketch/ganaderia-la-argentina (rama `main` = proyecto completo, rama `gh-pages` = lo que se publica, sacado de la carpeta `app/`).

## Publicar una versión nueva

1. Cambie `VERSION` en `app/sw.js` (por ejemplo `'v2'`). Así los celulares instalados descargan la actualización la próxima vez que tengan señal y muestran el botón "Actualizar".
2. Guarde los cambios y publique:

```powershell
git add -A; git commit -m "Descripción del cambio"; git push; git subtree push --prefix app origin gh-pages
```

## Recomendaciones

- Haga un **respaldo después de cada visita** y envíelo por WhatsApp o Drive cuando tenga señal.
- Lo más sencillo es que **una sola persona registre** en la visita. Si registran dos, junten los datos con el respaldo.
- En iPhone, instálela desde Safari con "Agregar a inicio". Si solo se abre en el navegador sin instalar, iOS puede borrar los datos tras varias semanas sin uso.
