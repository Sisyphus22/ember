# Ember

**A living globe for your desktop.** Ember is an interactive 3D Earth that shows what the planet looks like under different sea levels, how its land and sea floor rise and fall, and how temperatures move through the year. Everything is built from open, public-domain data.

![Ember showing the present-day coastline](docs/sea-level.png)

## Features

- **Sea level:** raise the sea up to +1,000 m or lower it to −130 m. Water only spreads into land it can reach from the ocean, so inland basins stay dry until the sea gets to them. Ember shows the area flooded, its share of today's land, and the five countries that lose the most. Presets cover the last ice age, 2100 projections, the Greenland ice sheet and all of Earth's ice.
- **Elevation:** land and sea floor in eleven height bands, each with its share of the Earth's surface. Smooth colours are an option.
- **Temperature:** average air temperature for each month (1991–2020), with a play button that runs through the year, plus the hottest and coldest land and the share of land below freezing or above 30 °C.
- **Hover anywhere** for the country, coordinates, height or depth, temperature, and the water depth at the chosen sea level.
- **Fly to any country** from the search box (press `/`). Adjust relief exaggeration, borders and auto-spin; keys `1`–`3` switch modes.

| Flooding at +66 m | Elevation | July temperature |
|---|---|---|
| ![](docs/flood.png) | ![](docs/elevation.png) | ![](docs/temperature.png) |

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
- `src/main.js` (bundled with esbuild into `app/renderer.js`) renders the globe with Three.js. A custom shader displaces the sphere by elevation, shades the relief from the height field, and colours it by mode. Shorelines are drawn from the interpolated height, so they follow contours rather than data cells.
- The sea-level model fills outward from the world ocean across every cell at or below the chosen level. Large lakes (Caspian, Great Lakes, Baikal, Dead Sea) keep their water but don't spread the sea. Dry depressions (Qattara, Lake Eyre, Turpan, Afar, Death Valley) stay land.
- `main.js` is the Electron shell. It serves the app over a private `ember://` scheme and opens source links in your browser.

## Data sources

| Dataset | Used for | Licence |
|---|---|---|
| [ETOPO 2022 Global Relief Model](https://www.ncei.noaa.gov/products/etopo-global-relief-model), NOAA NCEI, doi:10.25921/fd45-gt74 | Land height and sea-floor depth | Public domain |
| [GHCN_CAMS gridded 2 m temperature](https://psl.noaa.gov/data/gridded/data.ghcncams.html), NOAA PSL (Fan & van den Dool 2008) | Monthly land temperature 1991–2020 | Public domain |
| [NCEP/NCAR Reanalysis 1](https://psl.noaa.gov/data/gridded/data.ncep.reanalysis.derived.html), NOAA PSL (Kalnay et al. 1996) | Temperature over the sea, gaps on land, and replacing implausible values | Public domain |
| [Natural Earth](https://www.naturalearthdata.com/) 1:50m | Country borders and names | Public domain |

The sea-level scenarios are a simple "bathtub" model: they leave out tides, land rising or sinking, and how long ice takes to melt. Figures are approximate at the 10′ resolution.

## Roadmap ideas

- Mars mode (MOLA elevation)
- Land cover (ESA WorldCover) and population exposure (GHSL)
- Finer elevation tiles when zoomed in

## Licence

Code: MIT (see [LICENSE](LICENSE)). The data in `app/data/` is derived from the public-domain sources above.
