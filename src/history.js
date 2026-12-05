// History content: human species ranges (2 million years ago to 10,000 BC), ice sheets, sea level through
// time, and event cards. Ranges are a deliberately simple model drawn as overlapping discs around the
// regions where each species is known from fossils and sites; they show the broad picture, not borders.
// Dates follow published estimates and are rounded. Card texts are Ember's own.

export const NOW = 2025; // "years ago" counts back from here
export const HISTORY_START = 2_000_000; // years ago
export const HYDE_START = NOW + 10000;  // 10,000 BC in years ago

// --------------------------------------------------------------- time scale
// One log-scaled timeline: 0 = 2 million years ago, 1 = 2017 (the last population step).
const LOG_A = Math.log10(HISTORY_START), LOG_B = Math.log10(NOW - 2017);
export const posToYearsAgo = (p) => 10 ** (LOG_A + (LOG_B - LOG_A) * p);
export const yearsAgoToPos = (ya) => (LOG_A - Math.log10(Math.max(ya, NOW - 2017))) / (LOG_A - LOG_B);

export function timeLabel(ya, exact = false) {
  if (ya >= 1_000_000) return `${(ya / 1e6).toFixed(2).replace(/\.?0+$/, '')} million years ago`;
  if (ya >= 12_000) {
    const r = ya >= 100_000 ? 1000 : ya >= 20_000 ? 500 : 100;
    return `${(Math.round(ya / r) * r).toLocaleString('en-US')} years ago`;
  }
  const year = Math.round(NOW - ya);
  const r = exact ? 1 : year < -1000 ? 100 : year < 1000 ? 10 : 1;
  const y = Math.round(year / r) * r;
  return y <= 0 ? `${Math.abs(y - 1).toLocaleString('en-US')} BC` : `AD ${y}`;
}

// --------------------------------------------------------------- sea level
// Holocene: a standard deglacial curve. 12,000–798,000 years ago: Spratt & Lisiecki (2016) stack, filled in
// by scripts at build time (see SEA_STACK). Before that: a modelled 41,000-year glacial rhythm.
const HOLOCENE = [[0, 0], [5000, -1], [6000, -2], [7000, -5], [8000, -14], [9000, -24], [10000, -40], [11000, -52], [12000, -58]];
let SEA_STACK = null; // Float32Array, index = thousands of years ago (0..798)
export function setSeaStack(arr) { SEA_STACK = arr; }

export function seaLevelAt(ya) {
  const ka = ya / 1000;
  if (ya <= 12000) {
    for (let i = 1; i < HOLOCENE.length; i++) {
      if (ya <= HOLOCENE[i][0]) {
        const [y0, s0] = HOLOCENE[i - 1], [y1, s1] = HOLOCENE[i];
        return s0 + ((s1 - s0) * (ya - y0)) / (y1 - y0);
      }
    }
  }
  if (SEA_STACK && ka <= SEA_STACK.length - 1) {
    const i = Math.floor(ka), t = ka - i;
    const v = SEA_STACK[i] * (1 - t) + SEA_STACK[Math.min(i + 1, SEA_STACK.length - 1)] * t;
    // Blend into the Holocene curve so there is no jump at 12,000 years.
    if (ka < 14) return v + (-58 - SEA_STACK[12]) * (1 - (ka - 12) / 2);
    return v;
  }
  return -38 + 32 * Math.sin((2 * Math.PI * ka) / 41) + 6 * Math.sin((2 * Math.PI * ka) / 23);
}

// --------------------------------------------------------------- ice sheets
// Northern ice sheets, grown with how low the sea stands: full size near −120 m, gone above −40 m.
export const ICE = [
  { lon: -95, lat: 60, r: 2300 }, { lon: -75, lat: 55, r: 1500 }, { lon: -115, lat: 57, r: 1500 }, // Laurentide
  { lon: -125, lat: 55, r: 900 },  // Cordilleran
  { lon: 18, lat: 63, r: 1250 }, { lon: 30, lat: 64, r: 800 },     // Fennoscandian
  { lon: -4, lat: 56, r: 450 },    // British–Irish
  { lon: 60, lat: 72, r: 700 },    // Barents–Kara
];
export const iceFactor = (sea) => Math.max(0, Math.min(1, (-sea - 40) / 80));

// --------------------------------------------------------------- species
// Each keyframe lists discs [lon, lat, radius km] at a time (years ago). Discs are matched by position
// in the list between keyframes; a disc missing from a keyframe grows from or shrinks to nothing.
export const SPECIES = [
  {
    id: 'habilis', name: 'Homo habilis', color: '#d4a92a', from: 2_400_000, to: 1_500_000,
    note: 'Early toolmaker of East and southern Africa',
    keys: [
      { t: 2_400_000, d: [[36, 2, 400]] },
      { t: 2_000_000, d: [[36, 0, 1000], [27.7, -26, 450]] },
      { t: 1_600_000, d: [[36, -2, 900], [27.7, -26, 350]] },
      { t: 1_500_000, d: [[36, -2, 300], [27.7, -26, 0]] },
    ],
  },
  {
    id: 'erectus', name: 'Homo erectus', color: '#ea7a35', from: 1_900_000, to: 110_000,
    note: 'First to spread across Africa and Asia',
    keys: [
      { t: 1_900_000, d: [[36, 2, 600]] },
      { t: 1_800_000, d: [[30, 0, 2200], [44, 41, 600], [36, 32, 500]] },
      { t: 1_550_000, d: [[25, 5, 2600], [44, 41, 700], [36, 32, 800], [110, -7, 900], [109, 34, 900], [78, 22, 900]] },
      { t: 900_000, d: [[25, 5, 2600], [44, 41, 600], [36, 32, 700], [110, -6, 1200], [112, 33, 1300], [78, 22, 1300]] },
      { t: 500_000, d: [[25, 5, 0], [44, 41, 0], [36, 32, 0], [110, -6, 1200], [113, 33, 1300], [78, 20, 900]] },
      { t: 250_000, d: [[25, 5, 0], [44, 41, 0], [36, 32, 0], [110, -7, 700], [113, 32, 700], [78, 20, 0]] },
      { t: 110_000, d: [[25, 5, 0], [44, 41, 0], [36, 32, 0], [111, -7.4, 200], [113, 32, 0], [78, 20, 0]] },
    ],
  },
  {
    id: 'antecessor', name: 'Homo antecessor', color: '#c0784a', from: 1_200_000, to: 800_000,
    note: 'Early Europeans of the Iberian peninsula',
    keys: [
      { t: 1_200_000, d: [[-3.5, 42.3, 300]] },
      { t: 1_000_000, d: [[-3.5, 42, 600], [2, 46, 300]] },
      { t: 800_000, d: [[-3.5, 42, 400], [2, 46, 0]] },
    ],
  },
  {
    id: 'heidelbergensis', name: 'Homo heidelbergensis', color: '#a77bd6', from: 700_000, to: 200_000,
    note: 'Big-brained hunters of Africa and Europe',
    keys: [
      { t: 700_000, d: [[30, 2, 1200], [10, 48, 300]] },
      { t: 500_000, d: [[25, 0, 2600], [8, 48, 1300], [35, 32, 600], [20, -18, 1500]] },
      { t: 300_000, d: [[25, 0, 1800], [8, 48, 500], [35, 32, 300], [25, -20, 1200]] },
      { t: 200_000, d: [[25, 0, 0], [8, 48, 0], [35, 32, 0], [25, -20, 300]] },
    ],
  },
  {
    id: 'neanderthalensis', name: 'Neanderthals', color: '#4fb3e3', from: 400_000, to: 40_000,
    note: 'Ice-age people of Europe and western Asia',
    keys: [
      { t: 400_000, d: [[0, 45, 700], [15, 47, 500]] },
      { t: 250_000, d: [[0, 45, 1200], [16, 47, 1100], [36, 34, 400]] },
      { t: 120_000, d: [[0, 45, 1300], [18, 47, 1300], [37, 34, 600], [45, 40, 700], [65, 40, 700], [84, 51, 500]] },
      { t: 60_000, d: [[0, 44, 1200], [18, 46, 1200], [37, 34, 500], [45, 40, 700], [66, 40, 600], [84, 51, 400]] },
      { t: 45_000, d: [[-3, 41, 800], [15, 45, 600], [37, 34, 0], [44, 41, 300], [66, 40, 0], [84, 51, 0]] },
      { t: 40_000, d: [[-5, 37.5, 250], [15, 45, 0], [37, 34, 0], [44, 41, 0], [66, 40, 0], [84, 51, 0]] },
    ],
  },
  {
    id: 'denisovan', name: 'Denisovans', color: '#5fd0a9', from: 300_000, to: 40_000,
    note: 'Known mostly from DNA; spread across Asia',
    keys: [
      { t: 300_000, d: [[100, 35, 600]] },
      { t: 200_000, d: [[100, 35, 1300], [84.7, 51.4, 500], [118, 25, 600]] },
      { t: 80_000, d: [[100, 33, 1500], [84.7, 51.4, 600], [118, 25, 900], [105, 12, 1000]] },
      { t: 45_000, d: [[100, 33, 700], [84.7, 51.4, 200], [118, 25, 400], [110, 5, 800]] },
      { t: 40_000, d: [[100, 33, 0], [84.7, 51.4, 0], [118, 25, 0], [115, 0, 300]] },
    ],
  },
  {
    id: 'floresiensis', name: 'Homo floresiensis', color: '#f2655f', from: 700_000, to: 50_000,
    note: 'One-metre-tall islanders of Flores',
    keys: [
      { t: 700_000, d: [[121.1, -8.6, 160]] },
      { t: 50_000, d: [[120.4, -8.55, 160]] },
    ],
  },
  {
    id: 'luzonensis', name: 'Homo luzonensis', color: '#ff9f7f', from: 134_000, to: 50_000,
    note: 'Small-bodied species of Luzon, Philippines',
    keys: [
      { t: 134_000, d: [[121.8, 17.6, 200]] },
      { t: 50_000, d: [[121.8, 17.6, 200]] },
    ],
  },
  {
    id: 'naledi', name: 'Homo naledi', color: '#a7dc72', from: 335_000, to: 236_000,
    note: 'Small-brained species of South Africa',
    keys: [
      { t: 335_000, d: [[27.7, -26, 350]] },
      { t: 236_000, d: [[27.7, -26, 350]] },
    ],
  },
  {
    id: 'sapiens', name: 'Homo sapiens', color: '#ffd166', from: 315_000, to: 0,
    note: 'Our own species',
    keys: [
      { t: 315_000, d: [[-8.9, 31.9, 400], [36, 5, 500], [25, -28, 300]] },
      { t: 200_000, d: [[-2, 25, 1500], [30, 5, 2000], [25, -22, 1500], [15, 10, 1500]] },
      { t: 130_000, d: [[-2, 25, 1700], [30, 5, 2300], [25, -22, 1700], [15, 10, 1800], [35, 32, 0]] },
      { t: 100_000, d: [[-2, 25, 1700], [30, 5, 2300], [25, -22, 1700], [15, 10, 1800], [35, 32, 500], [48, 18, 600]] },
      { t: 80_000, d: [[-2, 25, 1700], [30, 5, 2300], [25, -22, 1700], [15, 10, 1800], [35, 32, 200], [48, 18, 900]] },
      { t: 65_000, d: [[-2, 25, 1700], [30, 5, 2300], [25, -22, 1700], [15, 10, 1800], [38, 32, 600], [50, 22, 1300], [75, 22, 1300], [100, 15, 800], [130, -13, 300]] },
      { t: 50_000, d: [[-2, 25, 1700], [30, 5, 2300], [25, -22, 1700], [15, 10, 1800], [40, 34, 1000], [50, 22, 1400], [78, 22, 1600], [105, 15, 1600], [134, -18, 1400], [113, 32, 900], [144, -6, 600]] },
      { t: 40_000, d: [[-2, 25, 1700], [30, 5, 2300], [25, -22, 1700], [15, 10, 1800], [40, 38, 1500], [50, 22, 1400], [80, 24, 1800], [105, 15, 1800], [135, -24, 2200], [113, 34, 1800], [144, -6, 900], [15, 48, 1500], [90, 52, 1300], [138, 36, 400]] },
      { t: 20_000, d: [[-2, 25, 1700], [30, 5, 2300], [25, -22, 1700], [15, 10, 1800], [40, 38, 1600], [50, 22, 1400], [80, 24, 1800], [105, 15, 1800], [135, -24, 2300], [115, 36, 2000], [144, -6, 900], [10, 44, 1300], [100, 55, 2200], [138, 36, 600], [-172, 64, 1000], [-106, 33, 300]] },
      { t: 14_500, d: [[-2, 25, 1700], [30, 5, 2300], [25, -22, 1700], [15, 10, 1800], [40, 38, 1600], [50, 22, 1400], [80, 24, 1800], [105, 15, 1800], [135, -24, 2300], [115, 36, 2000], [144, -6, 900], [12, 48, 1600], [100, 55, 2600], [138, 36, 600], [-165, 64, 1300], [-100, 38, 2000], [-65, -12, 2000], [-72, -40, 700]] },
      { t: 12_000, d: [[-2, 25, 1700], [30, 5, 2300], [25, -22, 1700], [15, 10, 1800], [40, 38, 1600], [50, 22, 1400], [80, 24, 1800], [105, 15, 1800], [135, -24, 2300], [115, 36, 2000], [144, -6, 900], [15, 52, 2000], [100, 58, 2800], [138, 36, 700], [-150, 64, 1500], [-95, 42, 2700], [-62, -12, 2800], [-70, -38, 1200]] },
    ],
  },
];

// --------------------------------------------------------------- events
// `ya` = years ago; `year` = calendar year (-500 = 500 BC). One of the two is given.
export const EVENTS = [
  { ya: 2_000_000, lon: 35.35, lat: -2.99, title: 'Homo habilis at Olduvai', text: 'Stone flakes and bones from Olduvai Gorge in Tanzania show early humans butchering animals with simple tools.' },
  { ya: 1_800_000, lon: 44.34, lat: 41.34, title: 'Out of Africa, the first time', text: 'Skulls at Dmanisi in Georgia show humans had left Africa about 1.8 million years ago, much earlier than once thought.' },
  { ya: 1_550_000, lon: 110.82, lat: -7.45, title: 'Homo erectus reaches Java', text: 'At Sangiran, fossils show Homo erectus living on Java. Low sea levels joined the island to mainland Asia.' },
  { ya: 1_200_000, lon: -3.52, lat: 42.35, title: 'First Europeans at Atapuerca', text: 'A jaw from the Sima del Elefante cave in northern Spain is among the oldest human fossils in western Europe.' },
  { ya: 780_000, lon: 115.93, lat: 39.69, title: 'Peking Man at Zhoukoudian', text: 'Caves near Beijing held dozens of Homo erectus individuals, living there on and off for hundreds of thousands of years.' },
  { ya: 700_000, lon: 121.1, lat: -8.6, title: 'Tiny humans on Flores', text: 'Teeth and a jaw at Mata Menge show small humans had reached Flores, an island never joined to the mainland.' },
  { ya: 430_000, lon: -3.52, lat: 42.35, title: 'Sima de los Huesos', text: 'A pit in the Atapuerca hills held at least 28 people from the lineage that would become the Neanderthals.' },
  { ya: 315_000, lon: -8.87, lat: 31.86, title: 'Oldest Homo sapiens', text: 'Fossils from Jebel Irhoud in Morocco, about 315,000 years old, push the origin of our species far back.' },
  { ya: 300_000, lon: 27.73, lat: -26.02, title: 'Homo naledi', text: 'In the Rising Star cave system a small-brained species lived at the same time as early Homo sapiens.' },
  { ya: 190_000, lon: 34.97, lat: 32.67, title: 'Sapiens in the Levant', text: 'A jaw from Misliya Cave in Israel shows our species had stepped out of Africa by about 190,000 years ago.' },
  { ya: 160_000, lon: 102.57, lat: 35.45, title: 'Denisovans on the Tibetan Plateau', text: 'A jaw from Baishiya Karst Cave, 3,280 m up, shows Denisovans living on the roof of the world.' },
  { ya: 100_000, lon: 21.22, lat: -34.41, title: 'Art at Blombos Cave', text: 'Engraved ochre and shell beads on the South African coast are early signs of symbolic thought.' },
  { ya: 67_000, lon: 121.82, lat: 17.7, title: 'Homo luzonensis', text: 'A foot bone from Callao Cave in the Philippines comes from a small species unknown until 2019.' },
  { ya: 65_000, lon: 132.62, lat: -12.5, title: 'Reaching Australia', text: 'At Madjedbebe in northern Australia, people were living 50,000 to 65,000 years ago after crossing open sea.' },
  { ya: 50_000, lon: 84.68, lat: 51.4, title: 'Neanderthals and Denisovans meet', text: 'At Denisova Cave in the Altai, a girl had a Neanderthal mother and a Denisovan father.' },
  { ya: 45_000, lon: 15, lat: 48, title: 'Sapiens spread into Europe', text: 'Modern humans settled across Europe, living alongside Neanderthals for several thousand years.' },
  { ya: 40_000, lon: -5.35, lat: 36.14, title: 'The last Neanderthals', text: 'By about 40,000 years ago Neanderthals had vanished; much of their DNA lives on in people today.' },
  { ya: 36_000, lon: 4.42, lat: 44.39, title: 'Chauvet Cave paintings', text: 'Lions, horses and rhinos painted in charcoal in southern France are among the oldest figurative art known.' },
  { ya: 22_000, lon: -106.3, lat: 32.8, title: 'Footprints at White Sands', text: 'Human footprints in New Mexico, dated to 21,000–23,000 years ago, suggest people reached the Americas early.' },
  { ya: 20_000, lon: 2, lat: 54, title: 'Last Glacial Maximum', text: 'Ice sheets covered much of North America and northern Europe. The sea stood about 120 m lower, and Doggerland joined Britain to Europe.' },
  { ya: 14_500, lon: -73.2, lat: -41.5, title: 'Monte Verde', text: 'A settlement of hide tents in southern Chile shows people had travelled the length of the Americas.' },
  { year: -9600, lon: 38.92, lat: 37.22, title: 'Göbekli Tepe', text: 'Hunter-gatherers raised huge carved stone pillars in what is now Turkey, thousands of years before writing.' },
  { year: -8500, lon: 39, lat: 35, title: 'Farming begins', text: 'In the Fertile Crescent people began sowing wheat and barley and herding goats and sheep.' },
  { year: -7400, lon: 32.83, lat: 37.67, title: 'Çatalhöyük', text: 'Several thousand people lived in this town of joined mud-brick houses, entered through their roofs.' },
  { year: -6500, lon: 2.5, lat: 54.5, title: 'Doggerland drowns', text: 'Rising seas cut Britain off from mainland Europe as the last of Doggerland went under.' },
  { year: -3200, lon: 45.64, lat: 31.32, title: 'Uruk and the first writing', text: 'In southern Mesopotamia, the city of Uruk grew to tens of thousands of people, and scribes began writing in cuneiform.' },
  { year: -3100, lon: 31.25, lat: 29.85, title: 'Egypt is united', text: 'Upper and Lower Egypt were joined under one ruler, beginning three thousand years of pharaohs.' },
  { year: -2600, lon: 68.14, lat: 27.33, title: 'Indus cities', text: 'Mohenjo-daro and Harappa had grid streets, drains and standard bricks, serving tens of thousands of people.' },
  { year: -2600, lon: -77.52, lat: -10.89, title: 'Caral in the Andes', text: 'Pyramids and plazas in Peru made Caral one of the oldest cities in the Americas.' },
  { year: -1250, lon: 114.3, lat: 36.1, title: 'Shang China', text: 'At Yinxu, the Shang capital, kings asked their ancestors questions by carving oracle bones, the oldest Chinese writing.' },
  { year: -1000, lon: 10.5, lat: 6, title: 'Bantu expansion', text: 'Farming peoples from West-Central Africa began spreading east and south, taking their languages and iron-working with them.' },
  { year: -1000, lon: -150, lat: -17, title: 'Into the Pacific', text: 'Seafarers sailed out to settle the islands of Remote Oceania, eventually reaching Hawaii, Rapa Nui and New Zealand.' },
  { year: -221, lon: 108.9, lat: 34.3, title: 'China united under Qin', text: 'The first emperor joined the warring states and standardised writing, coins and weights.' },
  { year: 117, lon: 12.49, lat: 41.89, title: 'Rome at its height', text: 'The Roman Empire reached its largest extent. With Han China, it held roughly half of all people alive.' },
  { year: 541, lon: 28.98, lat: 41.01, title: 'Plague of Justinian', text: 'The first known pandemic of plague swept the Mediterranean, killing a large share of people in its path.' },
  { year: 874, lon: -21.9, lat: 64.1, title: 'Iceland settled', text: 'Norse settlers reached Iceland, among the last large islands of the North Atlantic to be settled.' },
  { year: 1050, lon: -90.06, lat: 38.66, title: 'Cahokia', text: 'Near the Mississippi, a city of earthen mounds grew to perhaps 10,000–20,000 people.' },
  { year: 1150, lon: 103.87, lat: 13.41, title: 'Angkor', text: 'Angkor Wat was built in the Khmer capital, a sprawling city spread across a vast network of canals and reservoirs.' },
  { year: 1206, lon: 102.8, lat: 47.2, title: 'The Mongol conquests', text: 'Genghis Khan united the Mongols. Their conquests killed millions from China to Persia.' },
  { year: 1280, lon: 174.8, lat: -41.2, title: 'Māori reach New Zealand', text: 'Polynesian voyagers settled Aotearoa, the last major landmass to be reached by people.' },
  { year: 1347, lon: 12, lat: 45, title: 'The Black Death', text: 'Plague killed perhaps a third to a half of Europeans in a few years, and hit Asia and North Africa too.' },
  { year: 1520, lon: -99.13, lat: 19.43, title: 'Catastrophe in the Americas', text: 'After European contact, smallpox, war and forced labour cut the Indigenous population of the Americas by most of its size.' },
  { year: 1618, lon: 10.5, lat: 51, title: 'Thirty Years’ War', text: 'War, famine and disease emptied large parts of Germany.' },
  { year: 1770, lon: 88.4, lat: 22.6, title: 'Great Bengal Famine', text: 'Drought and harsh taxation under the East India Company led to the deaths of millions in Bengal.' },
  { year: 1800, lon: -0.13, lat: 51.5, title: 'One billion people', text: 'World population passed one billion. The industrial revolution was getting under way in Britain.' },
  { year: 1845, lon: -8, lat: 53.3, title: 'The Great Famine in Ireland', text: 'Potato blight caused famine and mass emigration. Ireland’s population has still not recovered to its 1840s level.' },
  { year: 1850, lon: 118.8, lat: 32.06, title: 'Taiping Rebellion', text: 'One of the deadliest wars in history devastated the lower Yangtze region of China.' },
  { year: -2560, lon: 31.13, lat: 29.98, place: 'Giza, Egypt', title: 'The Great Pyramid', text: 'Built for the pharaoh Khufu, it stayed the tallest building on Earth for almost 4,000 years.' },
  { year: -1754, lon: 44.42, lat: 32.54, place: 'Babylon, Iraq', title: 'Hammurabi’s laws', text: 'King Hammurabi had nearly 300 laws carved on a stone pillar, one of the oldest written law codes.' },
  { year: -1600, lon: 25.16, lat: 35.3, place: 'Knossos, Crete', title: 'Minoan palaces', text: 'Europe’s first great palace civilisation traded across the Aegean from its home on Crete.' },
  { year: -1200, lon: -94.65, lat: 18.1, place: 'San Lorenzo, Mexico', title: 'The Olmec', text: 'Mesoamerica’s first civilisation carved giant stone heads and laid foundations later built on by the Maya and Aztecs.' },
  { year: -753, lon: 12.49, lat: 41.89, place: 'Rome, Italy', title: 'Rome founded', text: 'By tradition the city was founded this year; it grew from a hilltop village to the centre of an empire.' },
  { year: -508, lon: 23.73, lat: 37.97, place: 'Athens, Greece', title: 'Democracy in Athens', text: 'Citizens began voting on laws themselves in their assembly, an idea that still shapes governments today.' },
  { year: -500, lon: 116.4, lat: 35.6, place: 'Qufu, China', title: 'Confucius', text: 'His teachings on duty, family and good government guided Chinese life for over two thousand years.' },
  { year: -528, lon: 84.99, lat: 24.7, place: 'Bodh Gaya, India', title: 'The Buddha', text: 'Tradition holds that Siddhartha Gautama reached enlightenment here, beginning Buddhism.' },
  { year: -331, lon: 29.92, lat: 31.2, place: 'Alexandria, Egypt', title: 'Alexandria founded', text: 'Alexander the Great’s new city became home to the ancient world’s greatest library.' },
  { year: -260, lon: 85.14, lat: 25.6, place: 'Pataliputra, India', title: 'Ashoka’s empire', text: 'After a bloody war the Mauryan emperor Ashoka turned to Buddhism and carved edicts of tolerance across India.' },
  { year: -130, lon: 108.9, lat: 34.3, place: 'Chang’an, China', title: 'The Silk Road opens', text: 'Han China’s envoys opened routes west; silk, spices, ideas and diseases travelled between Asia and Europe.' },
  { year: 79, lon: 14.48, lat: 40.75, place: 'Pompeii, Italy', title: 'Vesuvius buries Pompeii', text: 'Ash from the eruption preserved a whole Roman town, giving a snapshot of everyday life.' },
  { year: 330, lon: 28.98, lat: 41.01, place: 'Constantinople, Turkey', title: 'A new Rome', text: 'Emperor Constantine made Constantinople his capital; it ruled the eastern Roman world for over a thousand years.' },
  { year: 600, lon: -98.84, lat: 19.69, place: 'Teotihuacan, Mexico', title: 'Teotihuacan', text: 'With perhaps 100,000 people, the city of the Pyramid of the Sun was one of the largest in the world.' },
  { year: 622, lon: 39.61, lat: 24.47, place: 'Medina, Saudi Arabia', title: 'The rise of Islam', text: 'The Prophet Muhammad moved from Mecca to Medina; within a century Islam stretched from Spain to Central Asia.' },
  { year: 800, lon: -89.62, lat: 17.22, place: 'Tikal, Guatemala', title: 'Maya cities', text: 'Tikal and other Maya cities reached their peak, with writing, astronomy and towering temples.' },
  { year: 830, lon: 44.36, lat: 33.31, place: 'Baghdad, Iraq', title: 'House of Wisdom', text: 'Scholars in Baghdad translated and advanced Greek, Persian and Indian science, maths and medicine.' },
  { year: 1000, lon: -55.53, lat: 51.6, place: 'L’Anse aux Meadows, Canada', title: 'Vikings in America', text: 'Norse sailors built a camp in Newfoundland, nearly 500 years before Columbus.' },
  { year: 1324, lon: -3.0, lat: 16.77, place: 'Timbuktu, Mali', title: 'Mansa Musa and Timbuktu', text: 'Mali’s ruler made a famous pilgrimage to Mecca; Timbuktu became a great centre of trade and learning.' },
  { year: 1350, lon: 30.93, lat: -20.27, place: 'Great Zimbabwe', title: 'Great Zimbabwe', text: 'Massive dry-stone walls enclosed a trading city that linked inland gold to the Indian Ocean coast.' },
  { year: 1420, lon: 116.39, lat: 39.92, place: 'Beijing, China', title: 'The Forbidden City', text: 'The Ming emperors moved to Beijing and built the vast palace complex at its heart.' },
  { year: 1450, lon: -72.55, lat: -13.16, place: 'Machu Picchu, Peru', title: 'The Inca Empire', text: 'The largest empire in the Americas ran on mountain roads and knotted-cord records called quipu.' },
  { year: 1455, lon: 8.27, lat: 50.0, place: 'Mainz, Germany', title: 'The printing press', text: 'Gutenberg’s Bible marked the start of printing with movable type in Europe, spreading ideas fast.' },
  { year: 1492, lon: -74.5, lat: 24.1, place: 'San Salvador, Bahamas', title: 'Columbus crosses the Atlantic', text: 'His landing joined the Old and New Worlds, with vast and often devastating consequences.' },
  { year: 1503, lon: 11.26, lat: 43.77, place: 'Florence, Italy', title: 'The Renaissance', text: 'Leonardo, Michelangelo and others made Florence the heart of a rebirth in art and learning.' },
  { year: 1522, lon: -6.0, lat: 37.39, place: 'Seville, Spain', title: 'Around the world', text: 'The survivors of Magellan’s expedition returned, the first to sail all the way around the globe.' },
  { year: 1632, lon: 78.04, lat: 27.17, place: 'Agra, India', title: 'The Taj Mahal', text: 'Mughal emperor Shah Jahan began this marble tomb for his wife Mumtaz Mahal.' },
  { year: 1776, lon: -75.15, lat: 39.95, place: 'Philadelphia, USA', title: 'American independence', text: 'Thirteen colonies declared independence from Britain, founding the United States.' },
  { year: 1788, lon: 151.21, lat: -33.86, place: 'Sydney, Australia', title: 'The First Fleet', text: 'British ships arrived at Sydney Cove, beginning colonisation and great harm to Aboriginal peoples, who had lived there for over 60,000 years.' },
  { year: 1789, lon: 2.35, lat: 48.86, place: 'Paris, France', title: 'The French Revolution', text: 'The storming of the Bastille began a revolution that spread ideas of liberty and equality.' },
  { year: 1804, lon: -72.34, lat: 18.54, place: 'Port-au-Prince, Haiti', title: 'Haiti’s independence', text: 'Enslaved people overthrew French rule, creating the first free Black republic.' },
  { year: 1830, lon: -2.24, lat: 53.48, place: 'Manchester, England', title: 'Railways and factories', text: 'The Liverpool and Manchester Railway opened; Manchester was the world’s first industrial city.' },
  { year: 1869, lon: 32.55, lat: 30.6, place: 'Suez, Egypt', title: 'The Suez Canal', text: 'The canal joined the Mediterranean and the Red Sea, cutting weeks off voyages between Europe and Asia.' },
  { year: 1868, lon: 139.69, lat: 35.69, place: 'Tokyo, Japan', title: 'The Meiji Restoration', text: 'Japan opened up and industrialised at astonishing speed, with Edo renamed Tokyo as its capital.' },
  { year: 1917, lon: 30.31, lat: 59.94, place: 'St Petersburg, Russia', title: 'The Russian Revolution', text: 'Revolution toppled the Tsar and led to the Soviet Union, shaping the twentieth century.' },
  { year: 1945, lon: 132.46, lat: 34.39, place: 'Hiroshima, Japan', title: 'The atomic bomb', text: 'Atomic bombs destroyed Hiroshima and Nagasaki; the Second World War ended weeks later.' },
  { year: 1947, lon: 77.21, lat: 28.61, place: 'Delhi, India', title: 'Independence for India', text: 'India and Pakistan became independent, and partition uprooted some 15 million people.' },
  { year: 1957, lon: 63.31, lat: 45.96, place: 'Baikonur, Kazakhstan', title: 'Into space', text: 'Sputnik, the first artificial satellite, was launched; in 1961 Yuri Gagarin became the first person in space.' },
  { year: 1989, lon: 13.38, lat: 52.52, place: 'Berlin, Germany', title: 'The Berlin Wall falls', text: 'Crowds opened the wall dividing Berlin, and the Cold War soon came to an end.' },
  { year: 1994, lon: 28.19, lat: -25.75, place: 'Pretoria, South Africa', title: 'The end of apartheid', text: 'Nelson Mandela became South Africa’s first president elected by all its people.' },
  { year: 1918, lon: -98, lat: 38, title: 'The 1918 flu pandemic', text: 'Influenza infected about a third of the world’s people and killed tens of millions.' },
  { year: 1945, lon: 20, lat: 50, title: 'Second World War', text: 'Some 70–85 million people died, around 3% of the world’s population.' },
  { year: 1960, lon: 113, lat: 33, title: 'Great Chinese Famine', text: 'Policies of the Great Leap Forward led to famine that killed tens of millions.' },
  { year: 1987, lon: 78, lat: 22, title: 'Five billion people', text: 'Medicine, vaccines and higher crop yields drove the fastest growth in human history.' },
  { year: 2011, lon: 0, lat: 20, title: 'Seven billion people', text: 'Growth was slowing as families got smaller almost everywhere.' },
].map((e) => ({ ...e, ya: e.ya ?? NOW - (e.year < 0 ? e.year + 1 : e.year) })); // negative year = that many years BC (no year zero)

// --------------------------------------------------------------- migration routes
// The main routes people took, drawn as arrows that travel while they happen. Waypoints follow the
// coasts and land bridges of the time; `from` and `to` are when the move began and arrived (years ago),
// matched to the finds in EVENTS and to the species ranges above. A simplified picture: real
// dispersals were many small moves over generations, often back and forth.
const ya = (year) => NOW - year; // calendar year (negative = BC) -> years ago
export const ROUTES = [
  // Homo erectus
  { species: 'erectus', name: 'Homo erectus leaves Africa', from: 1_900_000, to: 1_800_000,
    path: [[36, 2], [37, 12], [33, 24], [35, 32], [39, 37], [44.3, 41.3]] },
  { species: 'erectus', name: 'Homo erectus crosses Asia to Java', from: 1_820_000, to: 1_560_000,
    path: [[35, 32], [47, 32], [55, 29], [63, 27], [72, 24], [78, 22], [86, 23], [94, 21], [99, 13], [102, 4], [106, -4], [110.8, -7.5]] },
  { species: 'erectus', name: 'Homo erectus reaches China', from: 1_700_000, to: 1_550_000,
    path: [[94, 21], [101, 25], [106, 29], [109, 34], [115.9, 39.7]] },
  { species: 'erectus', name: 'Early humans cross the sea to Flores', from: 900_000, to: 720_000,
    path: [[110.8, -7.5], [115, -8.2], [118, -8.6], [121.1, -8.6]] },
  // Into Europe
  { species: 'antecessor', name: 'First people reach western Europe', from: 1_400_000, to: 1_200_000,
    path: [[36, 32], [33, 38], [27, 41], [21, 43], [13, 45], [5, 44], [1, 42.5], [-3.5, 42.3]] },
  // Neanderthals spread east
  { species: 'neanderthalensis', name: 'Neanderthals spread east to the Altai', from: 200_000, to: 120_000,
    path: [[16, 47], [30, 46], [44, 41], [55, 41], [66, 40], [76, 45], [84.7, 51.4]] },
  // Homo sapiens
  { species: 'sapiens', name: 'Early Homo sapiens reach the Levant', from: 135_000, to: 110_000,
    path: [[36, 5], [37, 14], [33, 24], [32.5, 30], [35, 32.6]] },
  { species: 'sapiens', name: 'Homo sapiens cross into Arabia', from: 125_000, to: 100_000,
    path: [[40, 9], [43.4, 12.6], [45, 15], [48, 18]] },
  { species: 'sapiens', name: 'Out of Africa along the coast to India', from: 80_000, to: 70_000,
    path: [[39, 8], [43.4, 12.6], [49, 14.5], [55, 17], [59, 22.5], [62, 25.2], [67, 24.8], [72, 22], [76, 21]] },
  { species: 'sapiens', name: 'Through South-East Asia to Australia', from: 72_000, to: 64_000,
    path: [[76, 21], [83, 20], [89, 22], [94, 18], [98, 14], [101, 6], [104, 1], [108, -4], [114, -8], [119, -9], [124, -10], [128, -11.5], [132.6, -12.5]] },
  { species: 'sapiens', name: 'Across Sahul to New Guinea', from: 63_000, to: 52_000,
    path: [[132.6, -12.5], [136, -9], [140, -7], [144, -6]] },
  { species: 'sapiens', name: 'Across Australia', from: 62_000, to: 45_000,
    path: [[132.6, -12.5], [134, -18], [135, -24], [138, -30], [143, -36], [146.5, -42]] },
  { species: 'sapiens', name: 'Into East Asia', from: 62_000, to: 50_000,
    path: [[98, 14], [103, 20], [108, 26], [112, 30], [113, 34]] },
  { species: 'sapiens', name: 'Into Europe', from: 52_000, to: 45_000,
    path: [[35, 32.6], [36, 37], [32, 39.5], [29, 41], [25, 43], [20, 45], [15, 48], [5, 47], [-2, 43]] },
  { species: 'sapiens', name: 'Across Central Asia to Siberia', from: 52_000, to: 40_000,
    path: [[38, 34], [48, 36], [58, 38], [66, 40], [75, 45], [84.7, 51.4], [95, 53], [105, 53]] },
  { species: 'sapiens', name: 'Over to Japan', from: 42_000, to: 38_000,
    path: [[113, 34], [120, 37], [127, 37], [130, 34], [135, 35], [139, 36]] },
  { species: 'sapiens', name: 'Across Beringia', from: 32_000, to: 24_000,
    path: [[105, 53], [118, 58], [130, 62], [145, 64], [160, 65], [172, 66], [-172, 65], [-165, 64]] },
  { species: 'sapiens', name: 'Down the Pacific coast of the Americas', from: 24_000, to: 21_000,
    path: [[-165, 64], [-160, 58], [-150, 59], [-140, 58], [-133, 54], [-127, 48], [-124, 41], [-118, 34], [-106.3, 32.8]] },
  { species: 'sapiens', name: 'Into South America', from: 18_000, to: 14_500,
    path: [[-106.3, 32.8], [-101, 21], [-92, 15], [-84, 10], [-78, 6], [-79, -2], [-77, -11], [-71, -20], [-71, -30], [-73.2, -41.5]] },
  { species: 'sapiens', name: 'Across North America', from: 16_000, to: 12_500,
    path: [[-118, 34], [-110, 38], [-100, 40], [-90, 40], [-82, 38], [-76, 40]] },
  // Farming peoples and seafarers, after 10,000 BC
  { species: 'farmers', name: 'Farming spreads into Europe', from: ya(-7000), to: ya(-4000),
    path: [[39, 36], [33, 38], [27, 39.5], [23, 40.5], [21, 44], [18, 47], [12, 50], [5, 51], [-2, 52]] },
  { species: 'farmers', name: 'The Bantu expansion', from: ya(-1000), to: ya(500),
    path: [[10.5, 6], [16, 1], [22, -2], [28, -5], [33, -10], [33, -17], [31, -24], [29, -29]] },
  { species: 'seafarers', name: 'Austronesian voyagers sail south', from: ya(-3000), to: ya(-1350),
    path: [[121, 23.5], [121.5, 18], [123, 12], [125, 5], [130, -1], [140, -3], [150, -4]] },
  { species: 'seafarers', name: 'Lapita sailors reach Fiji and Samoa', from: ya(-1300), to: ya(-850),
    path: [[150, -4], [158, -8], [166, -15], [178, -18], [-172, -14]] },
  { species: 'seafarers', name: 'Polynesians reach Hawaii', from: ya(900), to: ya(1100),
    path: [[-172, -14], [-160, -16], [-150, -17], [-152, 0], [-155.5, 19.6]] },
  { species: 'seafarers', name: 'Polynesians reach Rapa Nui', from: ya(950), to: ya(1200),
    path: [[-150, -17], [-138, -20], [-125, -24], [-109.4, -27.1]] },
  { species: 'seafarers', name: 'Polynesians reach New Zealand', from: ya(1150), to: ya(1280),
    path: [[-150, -17], [-160, -21], [-170, -28], [180, -34], [174.8, -41.2]] },
  { species: 'seafarers', name: 'Norse voyages across the North Atlantic', from: ya(860), to: ya(1000),
    path: [[5, 60], [-7, 62], [-21.9, 64.1], [-45, 61], [-55.6, 51.6]] },
];
export const ROUTE_COLORS = { farmers: '#ffb35c', seafarers: '#7fd3ff' };
