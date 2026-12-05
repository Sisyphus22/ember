# Ember

**A living globe for your desktop.** Ember is an interactive 3D Earth that shows what the planet looks like under different sea levels, how its land and sea floor rise and fall, and how temperatures move through the year, and how humans spread across it over two million years. Everything is built from open, public-domain data.

![Ember showing the present-day coastline](docs/sea-level.png)

## Features

- **Sea level:** raise the sea up to +1,000 m or lower it to −130 m. Water only spreads into land it can reach from the ocean, so inland basins stay dry until the sea gets to them. Ember shows the area flooded, its share of today's land, and the five countries that lose the most. Presets cover the last ice age, 2100 projections, the Greenland ice sheet and all of Earth's ice.
- **Elevation:** land and sea floor in eleven height bands, each with its share of the Earth's surface. Smooth colours are an option.
- **Temperature:** average air temperature for each month (1991–2020), with a play button that runs through the year, plus the hottest and coldest land and the share of land below freezing or above 30 °C.
- **History:** one timeline from 2 million years ago to 2017. Before 10,000 BC it shows where each human species lived (*Homo erectus*, Neanderthals, Denisovans, *Homo sapiens* and others), with coastlines and ice sheets following the sea level of the time. From 10,000 BC it shows how many people lived where, from the HYDE 3.2.1 reconstruction, with world and country totals. Animated arrows trace the great journeys as they happen: *Homo erectus* out of Africa to Java and China, our own species along the coast to India, on to Australia, Europe, Siberia and across Beringia into the Americas, then farmers into Europe, the Bantu expansion and the Pacific voyagers. Each region only lights up once people arrive. More than 90 markers open notes on milestones and the cities where they happened, from the first stone tools at Olduvai through Babylon, Athens, Timbuktu and Beijing to the fall of the Berlin Wall; press play to watch it unfold at ½×, 1×, 2× or 4× speed.
- **Map:** a political map of the world with every country's name and flag, capitals and cities, and the names of oceans, seas, mountain ranges, deserts, plains, rivers and peaks; more names appear as you zoom in. The **Names** switch adds the same names to every other mode.
- **Country pages:** click a country in Map mode to open its own page: a shaded elevation map of the country alone with its cities, rivers and lakes and a legend of how much land lies in each band of height, plus its capital, people, area, highest and lowest land, what a sea 1, 7, 66 or 200 m higher would flood (and how many people live there), its cities' heights, its monthly temperatures and its neighbours. **Compare** puts two countries side by side on the same height scale with a table of their figures.
- **Animals:** 31 migrating species, including storks, cranes, swallows, Arctic terns, godwits, monarch butterflies, caribou, wildebeest, zebras, saiga, pronghorn, humpback, gray and blue whales, elephant seals and bats. Each moves as a glowing swarm along its yearly route, and you can play the year from January to December at ½× to 4×. Pick an animal, or click its swarm, to see its route and stops, where it is on that date and how far it travels in a year.
- **Crime (Crimes of History):** 125 serial-killer cases from 1828 to today, on a film-noir globe: Australia (Snowtown, Milat, the Birnies, Eric Edgar Cooke, Claremont and 19th-century poisoners and baby farmers), Britain, Europe, the Americas, Russia, Ukraine, Japan, India, South Korea, China, Pakistan, Indonesia, Egypt and South Africa. Each pin is coloured by what gave the killer away (a survivor, a witness, routine police work, their own mistake, forensic science, a confession, or never caught). Each case file covers the victims, what they did, their childhood, how they were caught, how they saw themselves, how it ended and what it taught, with links to newspapers of the time in free public archives (Trove, Chronicling America).
- **Mars:** switch planets in the top bar (or press `M`). Mars is drawn from NASA's laser altimeter (MOLA) with its polar ice and about 1,900 official names, mountains with their summit heights. Its panel has five tabs:
  - **Explore:** the solar system's biggest volcano, longest canyon and deepest basin, the possible lake under the south polar ice, the "Face on Mars" and more.
  - **Missions:** every lander and rover that has worked there, from Mars 3 to Perseverance and Zhurong.
  - **Settle:** where people might one day live, with each site rated for water ice, ease of landing, sunlight and shelter.
  - **Ocean:** fill the northern lowlands up to the possible ancient shorelines.
  - **Facts:** Mars compared with Earth.

  Hovering shows the height, the air pressure and whether liquid water could last there.
- **Terrain you can see:** the globe is drawn from elevation every 4 arc-minutes (about 7 km), and mountains really rise off the surface (30× by default, up to 100×). Ridges and valleys are shaded, and the major rivers and lakes are drawn on top; both can be switched off.
- **Zoom right in:** close to the ground, Ember loads finer elevation for the area in view (1′, 30″ or down to 15″, about 450 m) from NOAA's ETOPO 2022 server, with sharp coastlines and thinner rivers to match. Each area downloads once and is kept in `%APPDATA%\Ember\tiles`; offline, the built-in 4′ terrain is used.
- **Hover anywhere** for the country, coordinates, height or depth, temperature, and the water depth at the chosen sea level.
- **Fly to any country** from the search box (press `/`). Adjust relief exaggeration, borders and auto-spin; keys `1`–`7` switch modes.

| Flooding at +66 m | Elevation | July temperature |
|---|---|---|
| ![](docs/flood.png) | ![](docs/elevation.png) | ![](docs/temperature.png) |

| Himalaya and Tibet at 30× relief | Nile and Red Sea | Tasmania close up |
|---|---|---|
| ![](docs/mountains.png) | ![](docs/rivers.png) | ![](docs/closeup-tasmania.png) |

| Political map | Egypt’s country page | Serbia and Romania compared |
|---|---|---|
| ![](docs/map.png) | ![](docs/country-egypt.png) | ![](docs/country-compare.png) |

| Mars | An ocean at the Deuteronilus shoreline | Where people might live |
|---|---|---|
| ![](docs/mars.png) | ![](docs/mars-ocean.png) | ![](docs/mars-settle.png) |

| Crimes of History: Australia | Eric Edgar Cooke's case file |
|---|---|
| ![](docs/crime.png) | ![](docs/crime-case.png) |

| All migrants in mid-March | White storks on their way north |
|---|---|
| ![](docs/animals-all.png) | ![](docs/animals.png) |

| Out of Africa, 74,000 years ago | Human species, 48,000 years ago | Timbuktu, AD 1324 |
|---|---|---|
| ![](docs/history-routes.png) | ![](docs/history-species.png) | ![](docs/history-people.png) |

## Install (Windows)

Download `Ember Setup x.y.z.exe` from [Releases](../../releases) and run it. The installer isn't code-signed yet, so Windows SmartScreen may ask you to confirm ("More info" → "Run anyway").

## Run from source

```powershell
npm install
npm start          # bundle the renderer and open the app
npm run dist       # build the Windows installer into dist/
npm run data       # re-download and rebuild the data grids in app/data/ (optional, already included)
npm run icon       # redraw build/icon.png
```

Requires Node.js 20 or later.

## How it works

- `scripts/build-data.mjs` downloads the source datasets and converts them into small binary grids in `app/data/`: elevation at 10 arc-minutes (2160 × 1080), monthly temperature at 0.5°, Natural Earth borders, and a 0.25° country lookup grid.
- `scripts/build-history.py` reads the HYDE 3.2.1 population grids for 36 time steps straight out of the 5.3 GB archive at DANS with HTTP range requests, sums them to 0.25° and stores people per km² on a log scale (`app/data/population.bin.gz`), with world and country totals. It needs Python with `numpy` and `inflate64`.
- `scripts/build-terrain.mjs` (`npm run terrain`) builds the detailed layers used only for drawing: ETOPO 2022 every 4 arc-minutes (`app/data/relief.bin.gz`) and the Natural Earth 1:10m rivers and lakes (`app/data/water.bin.gz`), which the app draws into a texture when it starts.
- `scripts/build-atlas.mjs` (`npm run atlas`) gathers the names for Map mode from Natural Earth (countries with label points and political-map colours, populated places, marine and physical regions, peaks and river names) into `app/data/atlas.json`, and copies the country flags from `flag-icons`.
- `src/labels.js` places the names on a canvas over the globe, by rank for the current zoom and without overlaps. `src/countryPage.js` draws the country pages, using the same detail tiles as zooming in.
- `scripts/build-mars.mjs` (`npm run mars`) turns MOLA's 16 px/degree heights into Mars's terrain grids and the IAU names into labels; `src/mars.js` draws the Mars globe with its own shader, and `src/marsData.js` holds the places, missions and settlement sites.
- `src/animals.js` holds each species' yearly route as dated keyframes; `src/animalsMode.js` moves a few hundred particles per species along them, each with its own offset in place and time, and draws them on a canvas over the globe.
- `src/crimeData.js` holds the case files and `src/crimeMode.js` draws the pins (fanning out pins that share a city), the filters, the list and the case card.
- `src/detail.js` picks a detail level from the camera height, lays a 3 × 3 mosaic of 480 × 480 tiles over the view and blends it into the shader. `main.js` fetches the tiles from ERDDAP in binary (`.dods`) form and caches them on disk.
- `src/main.js` (bundled with esbuild into `app/renderer.js`) renders the globe with Three.js. A custom shader displaces the sphere by elevation, shades the relief from the height field, and colours it by mode. Shorelines are drawn from the interpolated height, so they follow contours rather than data cells.
- The sea-level model fills outward from the world ocean across every cell at or below the chosen level. Large lakes (Caspian, Great Lakes, Baikal, Dead Sea) keep their water but don't spread the sea. Dry depressions (Qattara, Lake Eyre, Turpan, Afar, Death Valley) stay land.
- `main.js` is the Electron shell. It serves the app over a private `ember://` scheme and opens source links in your browser.

## Data sources

| Dataset | Used for | Licence |
|---|---|---|
| [ETOPO 2022 Global Relief Model](https://www.ncei.noaa.gov/products/etopo-global-relief-model), NOAA NCEI, doi:10.25921/fd45-gt74 | Land height and sea-floor depth (10′ for calculations, 4′ for drawing) | Public domain |
| [GHCN_CAMS gridded 2 m temperature](https://psl.noaa.gov/data/gridded/data.ghcncams.html), NOAA PSL (Fan & van den Dool 2008) | Monthly land temperature 1991–2020 | Public domain |
| [NCEP/NCAR Reanalysis 1](https://psl.noaa.gov/data/gridded/data.ncep.reanalysis.derived.html), NOAA PSL (Kalnay et al. 1996) | Temperature over the sea, gaps on land, and replacing implausible values | Public domain |
| [Natural Earth](https://www.naturalearthdata.com/) 1:50m and 1:10m | Country borders and names, cities, seas, mountain ranges, deserts, peaks, rivers and lakes | Public domain |
| [flag-icons](https://github.com/lipis/flag-icons) | Country flags | MIT |
| [HYDE 3.2.1](https://doi.org/10.17026/dans-25g-gez3), Klein Goldewijk et al. (2017), Utrecht University / PBL, via DANS | Population from 10,000 BC to 2017 | CC0 |
| [MOLA MEGDR](https://pds-geosciences.wustl.edu/missions/mgs/megdr.html), Mars Global Surveyor, NASA PDS | Heights on Mars, 16 px/degree | Public domain |
| [Gazetteer of Planetary Nomenclature](https://planetarynames.wr.usgs.gov/), IAU / USGS | Names on Mars | Public domain |
| [Spratt & Lisiecki (2016)](https://www.ncei.noaa.gov/access/paleo-search/study/19982) sea-level stack, NOAA WDS Paleoclimatology | Sea level over the last 800,000 years | Public domain |

Animal migration routes and timings are Ember's own simplified summary of published tracking studies and field guides. Human species ranges, migration routes and dates, ice-sheet outlines and the history notes are Ember's own simplified summary of the published fossil, archaeological and historical record: they show the broad picture, not exact borders.

The sea-level scenarios are a simple "bathtub" model: they leave out tides, land rising or sinking, and how long ice takes to melt. Figures are approximate at the 10′ resolution.

## Roadmap ideas

- Land cover (ESA WorldCover) and population exposure (GHSL)

## Licence

Code: MIT (see [LICENSE](LICENSE)). The data in `app/data/` is derived from the public-domain sources above.
