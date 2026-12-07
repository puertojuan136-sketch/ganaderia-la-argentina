# Programa de inventario – Ganadería La Argentina

App web instalable (PWA) que funciona **sin internet**.

- El **computador principal** es el programa general. Muestra la tabla de inventario y los indicadores, guarda todas las fotos en grande y hace un respaldo automático en una carpeta.
- Los **celulares** son el apoyo para registrar en la finca.
- Todos los equipos se **sincronizan solos** por la nube (Firebase de Google) cuando hay internet.

## Qué hace

- **Inventario** por finca (Tocaría, El Cafeto, El Pueblo), con filtros. En el computador se ve como tabla y se ordena por cualquier columna.
- **Dos números**: todos los animales tienen un **consecutivo histórico** (la app sugiere el siguiente y avisa si se repite). Las hembras de vientre tienen además su **número de vientre** (chapeta, arete amarillo), que aparece como `V23`. Se puede buscar por cualquiera de los dos.
- **Hoja de vida** de cada animal: fotos, datos, reproducción, genealogía (madre, padre y abuelos), hijos e historial completo.
- **Padres**: toros padrotes del inventario o **pajillas de IATF**.
- **Registros**: vacunas, purgas, vitaminas, descorne, marcación, tratamientos, pesajes, servicios (monta o IATF), palpaciones, partos, abortos, destetes, traslados, ventas y muertes.
- **Jornada**: registra la misma actividad para muchos animales a la vez, como se trabaja en la visita mensual.
- **Pendientes** calculados solos: vacas por pasar a El Pueblo antes del parto, brucelosis, aftosa, palpaciones, destetes, machos por vender, riesgo de consanguinidad, vacas vacías, novillas listas y animales sin número.
- **Indicadores**: preñez, intervalo entre partos, edad al primer parto, inventario por finca, ventas y comparación de hijos por toro o pajilla (con peso ajustado a 205 días).
- **Sincronización** entre equipos. Cada equipo guarda todo localmente; con señal sube sus cambios y baja los de los demás. Si el mismo dato cambió en dos equipos, queda el cambio más reciente.
- **Respaldos**:
  - Respaldo automático diario en una carpeta del computador principal, con los últimos 60 días y todas las fotos. Si la carpeta está dentro de Google Drive, también queda en Drive.
  - Respaldo manual en un archivo.
  - Exportación a Excel (CSV).

## Archivos

```
app/                ← la app (esta carpeta es la que se publica)
  index.html        estructura
  styles.css        diseño
  app.js            pantallas
  logica.js         cálculos ganaderos (categorías, preñez, pendientes, indicadores)
  datos.js          guardado en el equipo, cola de cambios, fotos, respaldo
  nube.js           sincronización con Firebase
  nube-config.js    datos del proyecto de Firebase (null = sincronización apagada)
  carpeta.js        respaldo automático en una carpeta del computador
  db.js             base de datos del navegador (IndexedDB)
  logo.js, icons/   logo de la ganadería e íconos
  fechas.js, ejemplo.js, sw.js, manifest.webmanifest
firestore.rules     reglas de seguridad de la nube (quién puede entrar)
servidor.cjs        servidor solo para probar en este computador
```

## Enlace de la app

**https://puertojuan136-sketch.github.io/ganaderia-la-argentina/**

- **Computador:** ábralo en Chrome o Edge e instálelo con el ícono de instalar de la barra de direcciones. Luego, en **Sincronización**, márquelo como **Computador principal** y elija la carpeta de respaldos.
- **Celulares:** ábralo con internet e instálelo en la pantalla de inicio.
- **En todos:** conecte cada equipo con su cuenta de Google en **Más → Sincronización y respaldos**.

GitHub solo guarda el programa. Los datos de la ganadería viven en cada equipo y en la base de datos de Firebase, protegida por las reglas de `firestore.rules`.

Repositorio: https://github.com/puertojuan136-sketch/ganaderia-la-argentina. La rama `main` tiene el proyecto completo; la rama `gh-pages` es lo que se publica, sacado de la carpeta `app/`.

## Activar la sincronización (una sola vez)

1. En https://console.firebase.google.com cree un proyecto (plan gratuito "Spark"; no pide tarjeta).
2. **Authentication → Comenzar →** active el proveedor **Google**.
3. En **Authentication → Configuración → Dominios autorizados**, agregue `puertojuan136-sketch.github.io`.
4. **Firestore Database → Crear base de datos** en modo producción.
5. En **Firestore → Reglas**, pegue el contenido de `firestore.rules` con los correos de las personas autorizadas y publique.
6. En **Configuración del proyecto → Tus apps**, registre una app web (</>) y copie el objeto `firebaseConfig` dentro de `app/nube-config.js`.
7. Publique la versión nueva (siguiente sección).

## Probar en este computador

```powershell
node servidor.cjs
```

Luego abra http://localhost:5173. En `localhost` el modo sin internet viene apagado para que los cambios se vean de inmediato.

## Publicar una versión nueva

1. Cambie `VERSION` en `app/sw.js` (por ejemplo `'v3'`). Así los equipos instalados descargan la actualización la próxima vez que tengan señal y muestran el botón "Actualizar".
2. Guarde los cambios y publique:

```powershell
git add -A; git commit -m "Descripción del cambio"; git push; git subtree push --prefix app origin gh-pages
```

## Recomendaciones

- Abra el programa del computador con frecuencia para que reciba los cambios de los celulares y haga su respaldo diario.
- Si la nube no está activa, haga un **respaldo en archivo después de cada visita**.
- En iPhone, instálela desde Safari con "Agregar a inicio". Si solo se abre en el navegador sin instalar, iOS puede borrar los datos tras varias semanas sin uso.
