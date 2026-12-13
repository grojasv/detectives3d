// Adapted from the Mellis detective case generator. All player-facing copy is Spanish.
import {pick,shuffle,store} from './common.js';

const locations = [
  { id: 'bakery', icon: '🧁', name: 'Panadería de medianoche' },
  { id: 'train', icon: '🚂', name: 'Estación de la nube' },
  { id: 'forest', icon: '🌳', name: 'Bosque encantado' },
];

// The number is also the portrait and album ID. Keep old friends in place as the town grows.
const animals = ['🦊', '🐱', '🐰', '🐻', '🐼', '🐯', '🐭', '🐶', '🐨', '🐸', '🐷', '🐵', '🐺', '🦌', '🦝', '🐮', '🦭', '🦦', '🦁', '🦔'];
const characters = [
  ['Pip', '¡Apunto los secretos con tinta invisible!'],
  ['Mochi', '¡Puedo dormir la siesta de pie!'],
  ['Bean', '¡Hoy he aprendido a silbar!'],
  ['Dot', '¡Yo cuento hasta las pecas!'],
  ['Roo', '¡Siempre salto los dos últimos escalones!'],
  ['Coco', '¿Sabes hacer burbujas cuadradas?'],
  ['Lila', '¡Colecciono botones brillantes!'],
  ['Teo', '¡Si me pongo nervioso, me entra hipo!'],
  ['Nina', '¡Mi caracol se llama Rayo!'],
  ['Tic', '¡Reconozco cada reloj por el sonido!'],
  ['Uma', '¡Invento finales nuevos para los cuentos!'],
  ['Max', '¡Hablo tres idiomas y un poco de gato!'],
  ['Kiki', '¡Dibujo mapas de tesoros imaginarios!'],
  ['Ot', '¡Tengo un calcetín para cada día!'],
  ['Pepa', '¡Solo canto cuando llueve!'],
  ['Nil', '¡Mis aviones de papel hacen piruetas!'],
  ['Mimi', '¡Practico caras de sorpresa en el espejo!'],
  ['Bongo', '¡Todo me sirve de tambor!'],
  ['Sol', '¡Pongo nombre a todas las nubes!'],
  ['Toto', '¿Mi truco de magia? ¡Desaparecer en la bañera!'],
].map(([name, line], id) => ({ id, name, line, emoji: animals[id] }));

// Each confession can be told in the first person by any member of the cast.
const story = (id, item, title, ending) => ({ id, item, title, ending });
const stories = {
  bakery: [
    story('cake', '🎂', '¿Quién se ha llevado la tarta?',
      '¡Las luciérnagas hacen de velas!'),
    story('letter', '✉️', '¿Quién ha dejado la carta?',
      '¡Os invito a un pícnic en la luna!'),
    story('flour', '👣', '¿Quién ha pisado la harina?',
      '¡Enseñaba a los ratones a bailar claqué!'),
    story('bread', '🥖', '¿Quién ha hecho un pan tan largo?',
      '¡Toda la clase quería compartir un bocadillo!'),
    story('jam', '🍓', '¿Quién ha escrito con mermelada?',
      'Era una carta para desayunar. ¡Ya me la he comido!'),
    story('cookies', '🍪', '¿Quién ha hecho agujeros en las galletas?',
      '¡Son ruedas para mi coche de chocolate!'),
  ],
  train: [
    story('bags', '🧳', '¿Quién ha cambiado las maletas?',
      '¡Eran iguales! ¡Ahora tengo veinte pares de patines!'),
    story('whistle', '🎵', '¿Quién ha hecho maullar al tren?',
      '¡He grabado a mi gato para el nuevo silbato!'),
    story('ticket', '🎟️', '¿Quién ha picado todos los billetes?',
      '¡Si los miráis al trasluz, veréis estrellas!'),
    story('clock', '🕰️', '¿Quién ha parado el reloj?',
      '¡Quería cinco minutos más para despedirme!'),
    story('ducks', '🦆', '¿Quién ha llenado el vagón de patos?',
      '¡Van al mar y tienen tarifa de grupo!'),
    story('scarf', '🧣', '¿Quién ha tejido una bufanda para el tren?',
      'Echaba humo por la nariz. ¡Pensé que tenía frío!'),
  ],
  forest: [
    story('dragon', '🐉', '¿Quién ha despertado al dragón?',
      '¡He estornudado y ahora el dragón también estornuda!'),
    story('honey', '🍯', '¿Quién ha dibujado un camino de miel?',
      '¡Las hormigas no encontraban la fiesta!'),
    story('leaves', '🍂', '¿Quién ha barrido las hojas?',
      '¡He hecho una cama gigante para los erizos!'),
    story('acorn', '🌰', '¿Quién ha enterrado la bellota?',
      'Quiero una casa en un árbol. ¡Primero necesito el árbol!'),
    story('lights', '🏮', '¿Quién ha encendido los farolillos?',
      '¡Soy guía de las polillas que van de excursión!'),
    story('mushroom', '🍄', '¿Quién le ha cosido un gorro a la seta?',
      '¡Me dijo que ya se había cansado de los lunares!'),
  ],
};

// Bit positions match the five accessories in the portraits. Index 0 is absent, 1 present.
const features = [
  ['👓', 'Sin gafas', 'Con gafas'],
  ['🧢', 'Sin gorra', 'Gorra azul'],
  ['🎀', 'Sin pajarita', 'Pajarita roja'],
  ['⭐', 'Sin estrella', 'Estrella dorada'],
  ['🧥', 'Abrigo morado', 'Abrigo verde'],
];

function feature(look, bit) {
  const [icon, off, on] = features[bit];
  const present = !!(look & (1 << bit));
  return { bit, text: present ? on : off, icon: present || bit === 4 ? icon : '🚫' + icon };
}

// Save a bounded list of IDs, never the translated text. Keep playing in memory if storage is blocked.
const key = 'town-history';
const saved = store.get(key, {});
const history = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
const range = n => Array.from({ length: n }, (_, i) => i);
const outfits = range(32);

// Try every option once before reusing one. After that, keep a rolling exclusion window
// so the order doesn't settle into a predictable cycle. A chosen destination still counts.
function draw(name, ids, avoid, count = 1, chosen) {
  const previous = history[name];
  const seen = Array.isArray(previous) ? [...new Set(previous.filter(id => ids.includes(id)))] : [];
  const recent = seen.slice(-avoid);
  const available = shuffle(ids.filter(id => !recent.includes(id)));
  const next = ids.includes(chosen) ? [chosen] : [
    ...available.filter(id => !seen.includes(id)),
    ...available.filter(id => seen.includes(id)),
  ].slice(0, count);
  history[name] = [...seen.filter(id => !next.includes(id)), ...next];
  return next;
}

function make(level, destination) {
  const count = level === 3 ? 5 : level === 2 ? 4 : 3;
  const [location] = draw('places', locations.map(place => place.id), 2, 1, destination);
  const options = stories[location];
  const [id] = draw(location, options.map(s => s.id), 4);
  const mystery = options.find(s => s.id === id);
  const [who] = draw('cast', characters.map(c => c.id), 10);
  const [look] = draw('outfits', outfits, 5);
  const puzzles = draw('puzzles', range(7), 2, count);
  store.set(key, history);

  // Every clue rules out one specific lookalike. The rest of the outfit can vary freely
  // on features no witness mentioned. Any subset of k clues leaves exactly count + 1 - k people.
  const bits = shuffle(range(features.length)).slice(0, count);
  const mask = bits.reduce((n, bit) => n | (1 << bit), 0);
  const clues = bits.map((bit, i) => ({ ...feature(look, bit), puzzle: puzzles[i] }));
  const others = shuffle(characters.filter(c => c.id !== who));
  const people = bits.map((bit, i) => ({
    ...others[i], look: ((look ^ (1 << bit)) & mask) | (pick(outfits) & ~mask),
  }));
  people.push({ ...characters[who], look });
  shuffle(people);
  return { ...mystery, location, clues, people, answer: people.findIndex(c => c.id === who) };
}

export { locations, characters, make, feature, stories };
