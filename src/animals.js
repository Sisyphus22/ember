// Animal migrations through the year: Ember's own simplified summary of published tracking studies and
// field guides. Each species has one or more tracks; a track is a loop of keyframes
//   [month, day, lon, lat, spread km, place]
// that repeats every year. Between keyframes the animals travel along the great circle; where two
// keyframes share a place they stay there. `spread` is how widely the population is scattered.
// Routes are the broad picture of where most of the population goes, not the path of any one animal.

export const GROUPS = [
  { id: 'birds', name: 'Birds', color: '#ffb35c' },
  { id: 'insects', name: 'Insects', color: '#ff8fd0' },
  { id: 'land', name: 'Land mammals', color: '#ffe08a' },
  { id: 'sea', name: 'Sea mammals', color: '#7fd3ff' },
  { id: 'bats', name: 'Bats', color: '#c6a8ff' },
];

export const SPECIES = [
  // ---------------------------------------------------------------- birds
  {
    id: 'white-stork', group: 'birds', icon: '🐦', name: 'White stork', latin: 'Ciconia ciconia', trackNames: ['Western storks', 'Eastern storks'],
    text: 'Storks soar on rising warm air and avoid long sea crossings, so the European birds split into two streams: a western one over the Strait of Gibraltar and an eastern one over the Bosporus, the Levant and down the Nile.',
    tracks: [
      [[1, 1, -4, 13, 600, 'West African Sahel'], [2, 10, -4, 13, 600, 'West African Sahel'], [2, 25, -6, 31, 250, 'Morocco'], [3, 3, -5.6, 36, 60, 'the Strait of Gibraltar'],
        [3, 20, -1, 42, 350, 'Spain and France'], [4, 5, 6, 49, 500, 'nests in western Europe'], [8, 10, 6, 49, 500, 'nests in western Europe'], [8, 25, -3, 41, 350, 'Spain'],
        [9, 1, -5.6, 36, 60, 'the Strait of Gibraltar'], [9, 15, -6, 27, 300, 'western Sahara'], [10, 5, -4, 13, 600, 'West African Sahel']],
      [[1, 1, 28, -20, 900, 'eastern and southern Africa'], [2, 1, 28, -20, 900, 'eastern and southern Africa'], [2, 25, 32.5, -4, 400, 'East Africa'], [3, 10, 32.5, 15, 250, 'the Nile in Sudan'],
        [3, 20, 33, 29.5, 120, 'Sinai'], [3, 28, 35.5, 33, 100, 'the Levant'], [4, 5, 29, 41.1, 60, 'the Bosporus'], [4, 20, 22, 51, 600, 'nests in eastern Europe'],
        [8, 15, 22, 51, 600, 'nests in eastern Europe'], [8, 26, 29, 41.1, 60, 'the Bosporus'], [9, 3, 35.5, 33, 100, 'the Levant'], [9, 10, 33, 29.5, 120, 'Sinai'],
        [9, 25, 32.5, 15, 300, 'the Nile in Sudan'], [10, 20, 33, -2, 500, 'East Africa'], [11, 20, 28, -20, 900, 'eastern and southern Africa']],
    ],
  },
  {
    id: 'common-crane', group: 'birds', icon: '🐦', name: 'Common crane', latin: 'Grus grus',
    text: 'Tens of thousands of cranes gather at a few resting places, such as the island of Rügen and Lac du Der in France, before moving on to Spain’s oak pastures for the winter.',
    tracks: [[[1, 1, -6, 39, 300, 'Spain’s dehesas'], [2, 15, -6, 39, 300, 'Spain’s dehesas'], [3, 1, 4.8, 48.6, 150, 'Lac du Der, France'], [3, 20, 12.5, 53.5, 200, 'northern Germany'],
      [4, 10, 20, 60, 600, 'nests in Scandinavia and the Baltic'], [9, 15, 20, 60, 600, 'nests in Scandinavia and the Baltic'], [10, 5, 13.3, 54.5, 120, 'Rügen, Germany'],
      [11, 5, 4.8, 48.6, 150, 'Lac du Der, France'], [12, 1, -6, 39, 300, 'Spain’s dehesas']]],
  },
  {
    id: 'barn-swallow', group: 'birds', icon: '🐦', name: 'Barn swallow', latin: 'Hirundo rustica',
    text: 'Swallows feed on insects as they fly, crossing the Sahara and the rainforest to spend the northern winter in southern Africa, then return to the same barns.',
    tracks: [[[1, 1, 26, -27, 700, 'southern Africa'], [2, 20, 26, -27, 700, 'southern Africa'], [3, 15, 20, -3, 600, 'central Africa'], [3, 30, 5, 10, 600, 'West Africa'],
      [4, 12, 2, 26, 600, 'the Sahara'], [4, 25, 0, 40, 600, 'the Mediterranean'], [5, 10, 10, 50, 1200, 'nests across Europe'], [8, 25, 10, 50, 1200, 'nests across Europe'],
      [9, 10, -2, 38, 600, 'Spain'], [9, 25, 2, 25, 600, 'the Sahara'], [10, 10, 5, 8, 600, 'West Africa'], [11, 1, 18, -3, 600, 'central Africa'], [12, 1, 26, -27, 700, 'southern Africa']]],
  },
  {
    id: 'common-swift', group: 'birds', icon: '🐦', name: 'Common swift', latin: 'Apus apus',
    text: 'Swifts eat, drink and even sleep on the wing: a young swift may stay airborne for nearly a year without landing. They spend Europe’s winter over the Congo basin.',
    tracks: [[[1, 1, 23, -9, 1000, 'the Congo basin'], [3, 25, 23, -9, 1000, 'the Congo basin'], [4, 10, -8, 8, 600, 'Liberia and Guinea'], [4, 25, -5, 30, 500, 'Morocco'],
      [5, 10, 12, 51, 1200, 'nests in Europe'], [7, 31, 12, 51, 1200, 'nests in Europe'], [8, 10, 2, 40, 500, 'the Mediterranean'], [8, 25, 2, 15, 600, 'the Sahel'],
      [9, 15, 22, -2, 800, 'the Congo basin'], [12, 31, 23, -9, 1000, 'the Congo basin']]],
  },
  {
    id: 'arctic-tern', group: 'birds', icon: '🕊️', name: 'Arctic tern', latin: 'Sterna paradisaea',
    text: 'The longest migration of any animal: about 70,000 km a year from the Arctic to the edge of Antarctica and back, so terns see two summers every year.',
    tracks: [[[1, 1, -30, -65, 1200, 'the Weddell Sea, Antarctica'], [3, 20, -30, -65, 1200, 'the Weddell Sea, Antarctica'], [4, 15, -40, -42, 800, 'the South Atlantic'],
      [5, 5, -30, -8, 800, 'the tropical Atlantic'], [5, 22, -40, 22, 800, 'the central Atlantic'], [6, 5, -28, 52, 700, 'the North Atlantic'], [6, 15, -20, 72, 900, 'nests in the Arctic'],
      [7, 31, -20, 72, 900, 'nests in the Arctic'], [8, 25, -35, 50, 600, 'the North Atlantic'], [9, 20, -20, 15, 600, 'off West Africa'], [10, 25, -8, -30, 900, 'the South Atlantic'],
      [12, 1, -30, -65, 1200, 'the Weddell Sea, Antarctica']]],
  },
  {
    id: 'bar-tailed-godwit', group: 'birds', icon: '🐦', name: 'Bar-tailed godwit', latin: 'Limosa lapponica baueri',
    text: 'Godwits fly from Alaska to New Zealand in one go: about 11,000 km over the Pacific in nine or ten days, without eating, drinking or resting. They return by way of the Yellow Sea.',
    tracks: [[[1, 1, 174, -38, 500, 'New Zealand'], [3, 15, 174, -38, 500, 'New Zealand'], [3, 25, 121, 38, 350, 'the Yellow Sea'], [4, 30, 121, 38, 350, 'the Yellow Sea'],
      [5, 12, -162, 63, 400, 'nests in western Alaska'], [8, 25, -162, 63, 400, 'nests in western Alaska'], [9, 5, -163, 60, 200, 'the Yukon–Kuskokwim Delta'],
      [9, 15, 174, -37, 400, 'New Zealand'], [12, 31, 174, -38, 500, 'New Zealand']]],
  },
  {
    id: 'osprey', group: 'birds', icon: '🦅', name: 'Osprey', latin: 'Pandion haliaetus',
    text: 'Ospreys from Scotland and Scandinavia fish their way south through France and Spain, cross the Sahara and spend the winter on the coasts and rivers of West Africa.',
    tracks: [[[1, 1, -16, 13, 400, 'Senegal and the Gambia'], [3, 10, -16, 13, 400, 'Senegal and the Gambia'], [3, 25, -7, 29, 400, 'the western Sahara'], [4, 5, -2, 44, 400, 'France and Spain'],
      [4, 15, 5, 58, 900, 'nests in Scotland and Scandinavia'], [8, 25, 5, 58, 900, 'nests in Scotland and Scandinavia'], [9, 5, 0, 46, 400, 'France'], [9, 12, -4, 39, 300, 'Spain'],
      [9, 22, -9, 25, 400, 'the western Sahara'], [10, 3, -16, 13, 400, 'Senegal and the Gambia'], [12, 31, -16, 13, 400, 'Senegal and the Gambia']]],
  },
  {
    id: 'amur-falcon', group: 'birds', icon: '🦅', name: 'Amur falcon', latin: 'Falco amurensis',
    text: 'These small falcons gather in their hundreds of thousands in Nagaland, India, then cross the Arabian Sea, over 3,000 km of open water, on their way to southern Africa.',
    tracks: [[[1, 1, 27, -26, 700, 'southern Africa'], [3, 15, 27, -26, 700, 'southern Africa'], [4, 1, 38, -3, 600, 'East Africa'], [4, 12, 47, 8, 400, 'Somalia'],
      [4, 25, 52, 28, 500, 'Iran'], [5, 10, 85, 42, 700, 'Central Asia'], [5, 25, 122, 47, 800, 'nests in north-east China and the Amur'], [9, 25, 122, 47, 800, 'nests in north-east China and the Amur'],
      [10, 10, 94.3, 26, 150, 'Nagaland, India'], [10, 28, 78, 20, 500, 'central India'], [11, 6, 60, 12, 400, 'the Arabian Sea'], [11, 15, 42, 2, 500, 'Somalia and Kenya'],
      [12, 5, 27, -26, 700, 'southern Africa']]],
  },
  {
    id: 'ruby-throated-hummingbird', group: 'birds', icon: '🐦', name: 'Ruby-throated hummingbird', latin: 'Archilochus colubris',
    text: 'Weighing about three grams, many of these hummingbirds fly non-stop across the Gulf of Mexico, some 800 km in a single night and day.',
    tracks: [[[1, 1, -87, 14, 500, 'Central America'], [2, 25, -87, 14, 500, 'Central America'], [3, 8, -89, 19.5, 300, 'Yucatán'], [3, 18, -91, 29.8, 300, 'the Gulf coast'],
      [4, 10, -84, 36, 700, 'the eastern United States'], [5, 5, -80, 41, 1200, 'nests in eastern North America'], [8, 25, -80, 41, 1200, 'nests in eastern North America'],
      [9, 20, -92, 29.5, 400, 'the Gulf coast'], [10, 2, -89, 19.5, 300, 'Yucatán'], [10, 20, -87, 14, 500, 'Central America'], [12, 31, -87, 14, 500, 'Central America']]],
  },
  {
    id: 'short-tailed-shearwater', group: 'birds', icon: '🕊️', name: 'Short-tailed shearwater', latin: 'Ardenna tenuirostris',
    text: 'Also called the muttonbird. Some 20 million nest in burrows on islands in Bass Strait and around Tasmania, then loop around the whole Pacific to feed in the Bering Sea.',
    tracks: [[[1, 1, 147.5, -40.5, 300, 'nests in Bass Strait and Tasmania'], [4, 20, 147.5, -40.5, 300, 'nests in Bass Strait and Tasmania'], [5, 12, 150, 30, 800, 'off Japan'],
      [6, 1, -178, 57, 800, 'the Bering Sea'], [8, 25, -178, 57, 800, 'the Bering Sea'], [9, 15, -150, 25, 900, 'the eastern Pacific'], [10, 5, -170, -12, 800, 'the central Pacific'],
      [10, 18, 158, -33, 500, 'the Tasman Sea'], [10, 26, 147.5, -40.5, 300, 'nests in Bass Strait and Tasmania'], [12, 31, 147.5, -40.5, 300, 'nests in Bass Strait and Tasmania']]],
  },
  {
    id: 'eastern-curlew', group: 'birds', icon: '🐦', name: 'Eastern curlew', latin: 'Numenius madagascariensis',
    text: 'The world’s largest shorebird spends the southern summer on the mudflats of eastern Australia and nests in north-east Asia. The Yellow Sea, where it refuels, is shrinking fast, and the species is endangered.',
    tracks: [[[1, 1, 153, -27, 900, 'eastern Australia'], [3, 10, 153, -27, 900, 'eastern Australia'], [3, 25, 120, 37, 300, 'the Yellow Sea'], [4, 20, 120, 37, 300, 'the Yellow Sea'],
      [5, 5, 130, 54, 700, 'nests in north-east China and Russia'], [7, 20, 130, 54, 700, 'nests in north-east China and Russia'], [8, 5, 121, 38, 300, 'the Yellow Sea'],
      [8, 25, 121, 38, 300, 'the Yellow Sea'], [9, 8, 153, -27, 900, 'eastern Australia'], [12, 31, 153, -27, 900, 'eastern Australia']]],
  },
  {
    id: 'swainsons-hawk', group: 'birds', icon: '🦅', name: 'Swainson’s hawk', latin: 'Buteo swainsoni',
    text: 'Flocks of thousands of hawks funnel through Panama, where the Americas are narrowest, on a journey of up to 20,000 km a year between the prairies and the Argentine pampas.',
    tracks: [[[1, 1, -62, -33, 600, 'the Argentine pampas'], [2, 25, -62, -33, 600, 'the Argentine pampas'], [3, 15, -79.5, 9, 120, 'Panama'], [3, 30, -99, 28, 400, 'Texas'],
      [4, 20, -108, 44, 1000, 'nests on the Great Plains'], [8, 30, -108, 44, 1000, 'nests on the Great Plains'], [9, 20, -99, 28, 400, 'Texas'], [10, 10, -79.5, 9, 120, 'Panama'],
      [10, 25, -75, -5, 400, 'the Andes'], [11, 20, -62, -33, 600, 'the Argentine pampas'], [12, 31, -62, -33, 600, 'the Argentine pampas']]],
  },
  // ---------------------------------------------------------------- insects
  {
    id: 'monarch', group: 'insects', icon: '🦋', name: 'Monarch butterfly', latin: 'Danaus plexippus',
    text: 'Eastern monarchs cluster by the million on fir trees in the mountains of central Mexico for the winter. The trip north takes several generations; the last one of the summer flies all the way back south.',
    tracks: [[[1, 1, -100.25, 19.6, 60, 'fir forests of Michoacán, Mexico'], [3, 1, -100.25, 19.6, 60, 'fir forests of Michoacán, Mexico'], [3, 25, -99, 30, 500, 'Texas'],
      [5, 1, -92, 37, 900, 'the central United States'], [6, 5, -85, 43, 1300, 'the eastern United States and Canada'], [8, 25, -85, 43, 1300, 'the eastern United States and Canada'],
      [9, 20, -95, 36, 600, 'the Great Plains'], [10, 10, -99, 29, 400, 'Texas'], [11, 1, -100.25, 19.6, 60, 'fir forests of Michoacán, Mexico'], [12, 31, -100.25, 19.6, 60, 'fir forests of Michoacán, Mexico']]],
  },
  {
    id: 'painted-lady', group: 'insects', icon: '🦋', name: 'Painted lady', latin: 'Vanessa cardui',
    text: 'Over about six generations, painted ladies make a 15,000 km round trip between tropical Africa and northern Europe, flying high over the Sahara on the way back.',
    tracks: [[[1, 1, 5, 12, 1200, 'the Sahel and West Africa'], [2, 25, 5, 12, 1200, 'the Sahel and West Africa'], [3, 20, -3, 32, 700, 'north Africa'], [4, 15, 0, 40, 700, 'Spain and the Mediterranean'],
      [5, 25, 8, 50, 1000, 'central Europe'], [6, 25, 5, 57, 1000, 'Britain and Scandinavia'], [8, 10, 5, 57, 1000, 'Britain and Scandinavia'], [9, 1, 8, 47, 900, 'central Europe'],
      [9, 25, 0, 38, 700, 'the Mediterranean'], [10, 25, 2, 24, 800, 'over the Sahara'], [11, 25, 5, 12, 1200, 'the Sahel and West Africa']]],
  },
  {
    id: 'bogong-moth', group: 'insects', icon: '🦋', name: 'Bogong moth', latin: 'Agrotis infusa',
    text: 'Billions of bogong moths fly up to 1,000 km from the plains of Queensland, New South Wales and Victoria to spend the summer resting in cool caves in the Australian Alps, steering at night by the stars.',
    tracks: [[[1, 1, 148.3, -36.4, 120, 'caves in the Australian Alps'], [2, 28, 148.3, -36.4, 120, 'caves in the Australian Alps'], [4, 1, 146, -30, 500, 'the inland plains'],
      [9, 15, 146, -30, 500, 'the inland plains'], [10, 25, 148.3, -36.4, 120, 'caves in the Australian Alps'], [12, 31, 148.3, -36.4, 120, 'caves in the Australian Alps']]],
  },
  // ---------------------------------------------------------------- land mammals
  {
    id: 'caribou', group: 'land', icon: '🦌', name: 'Caribou (Porcupine herd)', latin: 'Rangifer tarandus',
    text: 'About 200,000 caribou walk up to 1,300 km each way between the forests of the Yukon and Alaska and the Arctic coastal plain, where the calves are born in early June.',
    tracks: [[[1, 1, -141, 66, 400, 'winter forests of the Yukon and Alaska'], [3, 31, -141, 66, 400, 'winter forests of the Yukon and Alaska'], [5, 20, -144, 69.8, 150, 'calving on the Arctic coastal plain'],
      [6, 25, -144, 69.8, 150, 'calving on the Arctic coastal plain'], [7, 25, -140, 68.5, 250, 'the Brooks Range'], [9, 20, -138, 67, 300, 'the Ogilvie Mountains'],
      [11, 15, -141, 66, 400, 'winter forests of the Yukon and Alaska'], [12, 31, -141, 66, 400, 'winter forests of the Yukon and Alaska']]],
  },
  {
    id: 'wildebeest', group: 'land', icon: '🐃', name: 'Blue wildebeest', latin: 'Connochaetes taurinus',
    text: 'About 1.3 million wildebeest, with zebras and gazelles, circle the Serengeti and Maasai Mara following the rains and fresh grass. Half a million calves are born in a few weeks each February.',
    tracks: [[[1, 1, 35, -3, 70, 'the southern Serengeti plains'], [3, 31, 35, -3, 70, 'calving on the southern plains'], [5, 15, 34.3, -2.2, 60, 'the western corridor'],
      [6, 25, 34.6, -1.9, 50, 'the Grumeti River'], [7, 25, 35, -1.55, 40, 'crossing the Mara River'], [9, 25, 35.1, -1.4, 50, 'the Maasai Mara'],
      [11, 5, 35.25, -2.2, 60, 'the eastern Serengeti'], [12, 10, 35, -3, 70, 'the southern Serengeti plains']]],
  },
  {
    id: 'zebra', group: 'land', icon: '🦓', name: 'Plains zebra', latin: 'Equus quagga',
    text: 'In Botswana, zebras make Africa’s longest known land migration: 500 km between the Chobe River in the dry season and the salt pans of Nxai Pan when the rains come.',
    tracks: [[[1, 1, 24.8, -19.9, 70, 'Nxai Pan'], [3, 31, 24.8, -19.9, 70, 'Nxai Pan'], [5, 10, 24.9, -18.2, 60, 'the Chobe River'], [11, 10, 24.9, -18.2, 60, 'the Chobe River'],
      [12, 15, 24.8, -19.9, 70, 'Nxai Pan']]],
  },
  {
    id: 'white-eared-kob', group: 'land', icon: '🦌', name: 'White-eared kob', latin: 'Kobus kob leucotis',
    text: 'Several million kob, with tiang and gazelles, move between the Sudd wetlands and the Boma and Badingilo plains of South Sudan: perhaps the largest land-mammal migration on Earth.',
    tracks: [[[1, 1, 31.5, 7.2, 150, 'the Sudd wetlands'], [4, 15, 31.5, 7.2, 150, 'the Sudd wetlands'], [5, 25, 33.5, 6.2, 150, 'the Boma and Badingilo plains'],
      [10, 30, 33.5, 6.2, 150, 'the Boma and Badingilo plains'], [12, 5, 31.5, 7.2, 150, 'the Sudd wetlands']]],
  },
  {
    id: 'saiga', group: 'land', icon: '🦌', name: 'Saiga antelope', latin: 'Saiga tatarica',
    text: 'Saiga cross the Kazakh steppe between southern deserts in winter and northern grasslands in summer. Herds have recovered from near-extinction to over a million animals.',
    tracks: [[[1, 1, 64, 44.5, 300, 'the southern deserts'], [3, 20, 64, 44.5, 300, 'the southern deserts'], [5, 1, 66, 47.5, 250, 'calving on the steppe'],
      [6, 1, 65, 49.5, 300, 'the northern steppe'], [9, 25, 65, 49.5, 300, 'the northern steppe'], [11, 20, 64, 44.5, 300, 'the southern deserts'], [12, 31, 64, 44.5, 300, 'the southern deserts']]],
  },
  {
    id: 'mongolian-gazelle', group: 'land', icon: '🦌', name: 'Mongolian gazelle', latin: 'Procapra gutturosa',
    text: 'Herds of these gazelles roam the open steppe of eastern Mongolia, among the last great grasslands without fences, following rain and fresh grass.',
    tracks: [[[1, 1, 114, 46, 300, 'the southern steppe'], [3, 31, 114, 46, 300, 'the southern steppe'], [6, 15, 113.5, 48.2, 300, 'the northern steppe'],
      [9, 15, 113.5, 48.2, 300, 'the northern steppe'], [11, 30, 114, 46, 300, 'the southern steppe']]],
  },
  {
    id: 'pronghorn', group: 'land', icon: '🦌', name: 'Pronghorn', latin: 'Antilocapra americana',
    text: 'On the “Path of the Pronghorn”, the fastest land animal in the Americas walks 250 km between Grand Teton National Park and the Upper Green River Basin of Wyoming.',
    tracks: [[[1, 1, -109.9, 42.6, 60, 'the Upper Green River Basin'], [4, 25, -109.9, 42.6, 60, 'the Upper Green River Basin'], [5, 15, -110.6, 43.8, 40, 'Grand Teton National Park'],
      [10, 25, -110.6, 43.8, 40, 'Grand Teton National Park'], [11, 20, -109.9, 42.6, 60, 'the Upper Green River Basin'], [12, 31, -109.9, 42.6, 60, 'the Upper Green River Basin']]],
  },
  {
    id: 'mule-deer', group: 'land', icon: '🦌', name: 'Mule deer', latin: 'Odocoileus hemionus',
    text: 'Collars revealed one of the longest deer migrations known: about 240 km from Wyoming’s Red Desert to the Hoback Basin, crossing rivers, roads and fences on the way.',
    tracks: [[[1, 1, -108.4, 42, 60, 'the Red Desert'], [4, 10, -108.4, 42, 60, 'the Red Desert'], [5, 20, -110.4, 43.3, 50, 'the Hoback Basin'], [10, 20, -110.4, 43.3, 50, 'the Hoback Basin'],
      [11, 30, -108.4, 42, 60, 'the Red Desert'], [12, 31, -108.4, 42, 60, 'the Red Desert']]],
  },
  {
    id: 'elk', group: 'land', icon: '🦌', name: 'Elk (wapiti)', latin: 'Cervus canadensis',
    text: 'Elk spend summer high on the Yellowstone plateau and walk down to the valleys around Jackson, Wyoming, when the snow gets deep.',
    tracks: [[[1, 1, -110.7, 43.5, 50, 'the National Elk Refuge, Jackson'], [4, 15, -110.7, 43.5, 50, 'the National Elk Refuge, Jackson'], [6, 15, -110.5, 44.4, 70, 'the Yellowstone plateau'],
      [10, 15, -110.5, 44.4, 70, 'the Yellowstone plateau'], [12, 1, -110.7, 43.5, 50, 'the National Elk Refuge, Jackson'], [12, 31, -110.7, 43.5, 50, 'the National Elk Refuge, Jackson']]],
  },
  {
    id: 'african-elephant', group: 'land', icon: '🐘', name: 'African elephant', latin: 'Loxodonta africana',
    text: 'Northern Botswana has the most elephants in Africa. In the dry season they crowd along the Chobe and Linyanti rivers; when the rains fill the pans they spread out across the Kalahari.',
    tracks: [[[1, 1, 23.5, -19.8, 220, 'the Kalahari pans'], [4, 1, 23.5, -19.8, 220, 'the Kalahari pans'], [5, 15, 24.4, -18.2, 110, 'the Chobe and Linyanti rivers'],
      [11, 1, 24.4, -18.2, 110, 'the Chobe and Linyanti rivers'], [12, 1, 23.5, -19.8, 220, 'the Kalahari pans'], [12, 31, 23.5, -19.8, 220, 'the Kalahari pans']]],
  },
  // ---------------------------------------------------------------- sea mammals
  {
    id: 'humpback', group: 'sea', icon: '🐋', name: 'Humpback whale', latin: 'Megaptera novaeangliae', trackNames: ['East Australia', 'Hawaii and Alaska'],
    text: 'Humpbacks feed in cold polar waters in summer and travel to warm tropical seas to give birth. Australia’s east-coast whales pass Sydney in June and rest in Hervey Bay on the way back south.',
    tracks: [
      [[1, 1, 160, -66, 900, 'feeding off Antarctica'], [4, 20, 160, -66, 900, 'feeding off Antarctica'], [6, 1, 152, -34, 120, 'the New South Wales coast'], [7, 15, 151.5, -20, 250, 'the Great Barrier Reef'],
        [8, 31, 151.5, -20, 250, 'the Great Barrier Reef'], [9, 25, 153.2, -25, 120, 'Hervey Bay'], [10, 15, 152, -34, 150, 'the New South Wales coast'], [11, 30, 160, -66, 900, 'feeding off Antarctica']],
      [[1, 1, -157, 20.5, 250, 'calving off Hawaii'], [3, 31, -157, 20.5, 250, 'calving off Hawaii'], [5, 15, -140, 55, 400, 'the Gulf of Alaska'], [6, 1, -135, 57, 300, 'feeding in south-east Alaska'],
        [9, 30, -135, 57, 300, 'feeding in south-east Alaska'], [11, 30, -157, 20.5, 250, 'calving off Hawaii']],
    ],
  },
  {
    id: 'gray-whale', group: 'sea', icon: '🐋', name: 'Gray whale', latin: 'Eschrichtius robustus',
    text: 'Gray whales swim about 16,000–20,000 km a year along the Pacific coast of North America, between the Bering and Chukchi seas and the warm lagoons of Baja California where the calves are born.',
    tracks: [[[1, 1, -114, 27.8, 80, 'calving in Baja California’s lagoons'], [3, 15, -114, 27.8, 80, 'calving in Baja California’s lagoons'], [4, 15, -123.5, 40, 120, 'off California'],
      [5, 15, -145, 59, 200, 'the Gulf of Alaska'], [6, 10, -168, 66, 400, 'feeding in the Bering and Chukchi seas'], [10, 10, -168, 66, 400, 'feeding in the Bering and Chukchi seas'],
      [11, 15, -131, 52, 200, 'off British Columbia'], [12, 15, -121, 35, 120, 'off California'], [12, 31, -117, 31, 100, 'off Baja California']]],
  },
  {
    id: 'blue-whale', group: 'sea', icon: '🐳', name: 'Blue whale', latin: 'Balaenoptera musculus',
    text: 'The largest animal that has ever lived feeds on krill off California in summer and autumn, then heads south to the Costa Rica Dome, a patch of cool, rich water in the tropical Pacific.',
    tracks: [[[1, 1, -92, 9.5, 300, 'the Costa Rica Dome'], [3, 31, -92, 9.5, 300, 'the Costa Rica Dome'], [5, 15, -112, 24, 250, 'off Baja California'], [6, 20, -121, 34.5, 250, 'feeding off California'],
      [10, 31, -121, 34.5, 250, 'feeding off California'], [12, 1, -112, 24, 250, 'off Baja California'], [12, 31, -96, 12, 300, 'the eastern tropical Pacific']]],
  },
  {
    id: 'elephant-seal', group: 'sea', icon: '🦭', name: 'Northern elephant seal', latin: 'Mirounga angustirostris',
    text: 'Elephant seals come ashore in California twice a year, to breed in winter and to moult in spring, and spend the rest of the year diving deep far out in the North Pacific, up to 20,000 km a year.',
    tracks: [[[1, 1, -122.3, 37.1, 80, 'breeding beaches in California'], [2, 25, -122.3, 37.1, 80, 'breeding beaches in California'], [4, 5, -148, 45, 900, 'feeding in the North Pacific'],
      [5, 10, -122.3, 37.1, 80, 'moulting on California’s beaches'], [6, 25, -122.3, 37.1, 80, 'moulting on California’s beaches'], [9, 15, -155, 47, 900, 'feeding in the North Pacific'],
      [12, 1, -122.3, 37.1, 80, 'breeding beaches in California'], [12, 31, -122.3, 37.1, 80, 'breeding beaches in California']]],
  },
  // ---------------------------------------------------------------- bats
  {
    id: 'free-tailed-bat', group: 'bats', icon: '🦇', name: 'Mexican free-tailed bat', latin: 'Tadarida brasiliensis',
    text: 'Each spring millions of females fly north from Mexico to raise their young in caves in Texas. Bracken Cave alone holds over 15 million bats, the largest bat colony on Earth.',
    tracks: [[[1, 1, -100, 21, 500, 'central Mexico'], [3, 1, -100, 21, 500, 'central Mexico'], [4, 10, -98.35, 29.7, 150, 'Bracken Cave, Texas'], [9, 30, -98.35, 29.7, 150, 'Bracken Cave, Texas'],
      [11, 10, -100, 21, 500, 'central Mexico'], [12, 31, -100, 21, 500, 'central Mexico']]],
  },
  {
    id: 'fruit-bat', group: 'bats', icon: '🦇', name: 'Straw-coloured fruit bat', latin: 'Eidolon helvum',
    text: 'For a few weeks from late October, around ten million fruit bats gather in a small patch of swamp forest in Kasanka, Zambia, to feast on ripe fruit: the largest mammal gathering in the world.',
    tracks: [[[1, 1, 30.25, -12.6, 40, 'Kasanka, Zambia'], [1, 10, 30.25, -12.6, 40, 'Kasanka, Zambia'], [2, 20, 24, -4, 500, 'the Congo basin'], [9, 30, 24, -4, 500, 'the Congo basin'],
      [10, 28, 30.25, -12.6, 40, 'Kasanka, Zambia'], [12, 31, 30.25, -12.6, 40, 'Kasanka, Zambia']]],
  },
  {
    id: 'flying-fox', group: 'bats', icon: '🦇', name: 'Grey-headed flying fox', latin: 'Pteropus poliocephalus',
    text: 'These big bats follow eucalypts as they flower along Australia’s east coast, from Queensland in winter to Victoria in summer. They are vital pollinators of the forests.',
    tracks: [[[1, 1, 146, -37.5, 300, 'Victoria and southern NSW'], [3, 1, 146, -37.5, 300, 'Victoria and southern NSW'], [5, 1, 152.5, -30, 250, 'northern NSW'],
      [6, 15, 153, -27, 250, 'south-east Queensland'], [8, 31, 153, -27, 250, 'south-east Queensland'], [10, 25, 151, -33.8, 250, 'the Sydney basin'], [12, 15, 146, -37.5, 300, 'Victoria and southern NSW']]],
  },
  {
    id: 'nathusius-pipistrelle', group: 'bats', icon: '🦇', name: 'Nathusius’ pipistrelle', latin: 'Pipistrellus nathusii',
    text: 'A bat that weighs as little as a sugar cube flies up to 2,000 km from the Baltic to western Europe each autumn, often across the open sea.',
    tracks: [[[1, 1, 2, 47, 400, 'France and the Low Countries'], [4, 10, 2, 47, 400, 'France and the Low Countries'], [5, 10, 24, 57, 400, 'the Baltic states'], [8, 25, 24, 57, 400, 'the Baltic states'],
      [9, 15, 8, 53, 300, 'the German and Dutch coasts'], [10, 10, 2, 47, 400, 'France and the Low Countries'], [12, 31, 2, 47, 400, 'France and the Low Countries']]],
  },
];

// Day of the year (0-364) for a month (1-12) and day.
const START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
export const dayOf = (m, d) => START[m - 1] + d - 1;
export const MONTH_START = START;
