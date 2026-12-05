"""Builds Ember's population history from HYDE 3.2.1 (Klein Goldewijk et al. 2017, CC0).

Reads only the population-count grids it needs out of the 5.3 GB HYDE archive at DANS, using
HTTP range requests, and writes:

  app/data/population.bin.gz   Uint8 [steps][720][1440]: people per km² on a log scale (see ENCODING)
  app/data/population.json     the years of the steps, world totals, and totals per country

Run with: python scripts/build-history.py
"""
import gzip, io, json, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from remote_zip import open_remote, read_entry

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
RAW = os.path.join(ROOT, 'data-raw', 'hyde')
OUT = os.path.join(ROOT, 'app', 'data')
URL = 'https://archaeology.datastations.nl/api/access/datafile/5490328'  # HYDE3_2_1-baseline.zip, doi:10.17026/dans-25g-gez3
os.makedirs(RAW, exist_ok=True)

STEPS = (['10000BC', '9000BC', '8000BC', '7000BC', '6000BC', '5000BC', '4000BC', '3000BC', '2000BC', '1000BC', '0AD']
         + [f'{y}AD' for y in range(100, 1800, 100)]
         + ['1750AD', '1800AD', '1850AD', '1900AD', '1950AD', '1970AD', '2000AD', '2017AD'])
STEPS = sorted(set(STEPS), key=lambda s: -int(s[:-2]) if s.endswith('BC') else int(s[:-2]))
YEARS = [-int(s[:-2]) if s.endswith('BC') else int(s[:-2]) for s in STEPS]

# Encoding: 0 = nobody; otherwise 1 + 254 * (log10(density) + 3) / 7, i.e. 0.001 to 10,000 people per km².
LOG_MIN, LOG_SPAN = -3.0, 7.0

CW, CH = 1440, 720
cgrid = np.fromfile(os.path.join(OUT, 'countrygrid.bin'), dtype=np.uint8).reshape(CH, CW)
countries = json.load(open(os.path.join(OUT, 'countries.json'), encoding='utf8'))

# Cell areas (km²) at 0.25°.
R = 6371.0
lat_edges = np.radians(90 - np.arange(CH + 1) * 0.25)
row_area = 2 * np.pi * R * R * (np.sin(lat_edges[:-1]) - np.sin(lat_edges[1:])) / CW
area = np.repeat(row_area[:, None], CW, axis=1)


def load_step(step, zf):
    cache = os.path.join(RAW, f'popc_{step}.npy')
    if os.path.exists(cache):
        return np.load(cache)
    name = f'baseline/asc/{step}_pop/popc_{step}.asc'
    print(f'  reading {name} …', flush=True)
    with io.TextIOWrapper(io.BytesIO(read_entry(zf, name)), encoding='ascii') as text:
        header = {}
        for _ in range(6):
            k, v = text.readline().split()
            header[k.lower()] = float(v)
        ncols, nrows, nodata = int(header['ncols']), int(header['nrows']), header['nodata_value']
        grid = np.loadtxt(text, dtype=np.float64, max_rows=nrows)
    assert grid.shape == (nrows, ncols) == (2160, 4320), grid.shape
    grid[grid == nodata] = 0
    grid[grid < 0] = 0
    # 5' -> 0.25°: sum each 3 x 3 block of people.
    coarse = grid.reshape(CH, 3, CW, 3).sum(axis=(1, 3)).astype(np.float32)
    np.save(cache, coarse)
    return coarse


def main():
    zf = None
    frames, world, per_country = [], [], {}
    for step, year in zip(STEPS, YEARS):
        if not os.path.exists(os.path.join(RAW, f'popc_{step}.npy')) and zf is None:
            zf = open_remote(URL)
        people = load_step(step, zf)
        world.append(float(people.sum()))
        sums = np.bincount(cgrid.ravel(), weights=people.ravel(), minlength=256)
        for c in countries:
            per_country.setdefault(str(c['id']), []).append(int(round(sums[c['id']])))
        dens = people / area
        enc = np.zeros(dens.shape, dtype=np.uint8)
        pos = dens > 10 ** LOG_MIN
        enc[pos] = np.clip(1 + 254 * (np.log10(dens[pos]) - LOG_MIN) / LOG_SPAN, 1, 255).astype(np.uint8)
        frames.append(enc)
        print(f'  {year:>6}: {world[-1] / 1e6:9.1f} million', flush=True)
    data = np.stack(frames)
    with gzip.open(os.path.join(OUT, 'population.bin.gz'), 'wb', compresslevel=9) as f:
        f.write(data.tobytes())
    json.dump({'years': YEARS, 'width': CW, 'height': CH, 'logMin': LOG_MIN, 'logSpan': LOG_SPAN,
               'world': [round(w) for w in world], 'countries': per_country},
              open(os.path.join(OUT, 'population.json'), 'w'), separators=(',', ':'))
    print('wrote', len(YEARS), 'steps,', os.path.getsize(os.path.join(OUT, 'population.bin.gz')) // 1024, 'KB')


main()
