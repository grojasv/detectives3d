# Detectives de Villa Lluvia

[Entrar en Villa Lluvia](https://detectives3d.rvlabs.app/)

Una aventura de deducción en español para móviles. Las gemelas de Mellis recorren una ciudad en miniatura guiadas por el búho detective. Hay 18 misterios repartidos entre la panadería, la estación y el bosque. Cada investigación visita los tres lugares.

## Cómo jugar

- Elige Rápido, Clásico o Experto para reunir tres, cuatro o cinco pistas. En Dúo, pasa el móvil entre las dos detectives. Cada caso alterna quién empieza.
- Desliza un dedo para girar y usa dos dedos para acercarte. Toca el suelo para caminar o toca un objeto para examinarlo. El botón ◎ recupera la vista inicial.
- Gira el farol, levanta cubiletes, abre el cofre, busca huellas, cuenta diamantes, compara llaves y repite melodías. El búho explica las acciones y ofrece ejemplos.
- Empiezas con tres corazones. Tras dos fallos en la misma prueba, el búho enseña la solución. Al perder el último corazón comienza un misterio nuevo.
- En la rueda de sospechosos, el cuaderno compartido recuerda una pista cada cinco segundos. Mira cada figura desde distintos ángulos y descarta a quienes no encajen. El álbum conserva los últimos 40 casos.

## Desarrollo

Se necesita Node.js 24 o superior. Instala las dependencias con `npm ci` y ejecuta `npm run dev`. La aplicación usa Three.js, Vite, WebGL 2 y la fuente Fredoka. Los personajes, escenarios y objetos se generan con geometría local.

- `npm test` comprueba 10 000 casos, todas las combinaciones de pistas y las escenas.
- `npm run test:mobile` usa Chrome y Playwright para jugar con controles táctiles en vertical y horizontal. Fija el itinerario de pruebas en el servidor local.
- `npm run build` genera `dist/` y la caché sin conexión. GitHub Actions publica la rama principal en GitHub Pages.
- `npm run test:release` comprueba la versión publicada en Chrome, incluida la recarga sin conexión en dos tamaños de móvil. Para probar otro servidor usa `npm run test:release -- URL`.

Todo el progreso se guarda en el dispositivo. Para escuchar al búho se necesita una voz en español disponible en el navegador. El juego incluye instrucciones escritas y señales visuales.

Inspirado en [Agència de detectives de Laboratorio Mellis](https://github.com/grojasv/laboratorio-mellis/tree/main/games/detective). Conserva la lógica de deducción, las historias, las gemelas y los personajes de la agencia original. Licencias de terceros en [AVISOS.txt](public/AVISOS.txt).
