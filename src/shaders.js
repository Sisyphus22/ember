// GLSL for the globe and its atmosphere. Positions on the unit sphere map to lon/lat as
// x = cos(lat) sin(lon), y = sin(lat), z = cos(lat) cos(lon), so 0°E faces +Z.

const COMMON = /* glsl */ `
  const float PI = 3.14159265359;
  const float EARTH_M = 6371000.0;
  vec2 dirToUv(vec3 d) {
    float lon = atan(d.x, d.z);
    float lat = asin(clamp(d.y, -1.0, 1.0));
    return vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI);
  }
`;

export const GLOBE_VERT = /* glsl */ `
  ${COMMON}
  uniform sampler2D uElev;
  uniform sampler2D uMask;
  uniform float uExag;
  uniform float uSea;
  uniform int uMode;
  uniform vec2 uTexel;
  varying vec3 vDir;
  varying vec3 vWorld;

  void main() {
    vec3 d = normalize(position);
    vec2 uv = dirToUv(d);
    // The mesh is coarser than the height data: average around the vertex, but lean towards the
    // highest sample so ridges and peaks keep their height.
    vec2 o = uTexel * 1.3;
    float h0 = textureLod(uElev, uv, 0.0).r;
    float h1 = textureLod(uElev, uv + vec2(o.x, 0.0), 0.0).r;
    float h2 = textureLod(uElev, uv - vec2(o.x, 0.0), 0.0).r;
    float h3 = textureLod(uElev, uv + vec2(0.0, o.y), 0.0).r;
    float h4 = textureLod(uElev, uv - vec2(0.0, o.y), 0.0).r;
    float hAvg = (h0 * 2.0 + h1 + h2 + h3 + h4) / 6.0;
    float h = mix(hAvg, max(max(max(h1, h2), max(h3, h4)), h0), 0.4);
    vec3 m = textureLod(uMask, uv, 0.0).rgb;
    float wet = max(step(0.01, m.r) * step(h, uSea), step(0.5, m.b));
    float sea0 = step(0.01, m.g) * step(h, 0.0);
    float surf = max(h, 0.0) * (1.0 - sea0);
    if (uMode == 0 || uMode == 3) surf = mix(surf, max(uSea, 0.0), wet);
    vec3 p = d * (1.0 + uExag * surf / EARTH_M);
    vDir = d;
    vec4 w = modelMatrix * vec4(p, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const GLOBE_FRAG = /* glsl */ `
  ${COMMON}
  uniform sampler2D uElev;
  uniform sampler2D uMask;
  uniform sampler2D uTemp;
  uniform sampler2D uPalElev;
  uniform sampler2D uPalElevStep;
  uniform sampler2D uPalTemp;
  uniform sampler2D uOverlay;
  uniform sampler2D uPolit;        // political map colours, alpha = belongs to a country
  uniform sampler2D uWater;
  uniform float uRivers;
  uniform int uMode;
  uniform float uSea;
  uniform float uExag;
  uniform float uStepped;
  uniform vec3 uLight;
  uniform vec2 uTexel;
  uniform vec3 uCamPos;
  uniform sampler2D uDetail;       // fine elevation mosaic around the view (see detail.js)
  uniform sampler2D uDetailWater;  // rivers (R) and lakes (G) drawn for that mosaic
  uniform vec4 uDetailBox;         // mosaic origin and size in the globe's uv
  uniform vec2 uDetailTexel;       // one mosaic texel in the globe's uv
  uniform float uDetailOn;
  uniform vec2 uMaskTexel;
  varying vec3 vDir;
  varying vec3 vWorld;

  vec2 detailQ(vec2 uv) { return vec2(fract(uv.x - uDetailBox.x) / uDetailBox.z, (uv.y - uDetailBox.y) / uDetailBox.w); }
  // Detail weight: full inside the mosaic, fading out towards its edges.
  float detailW(vec2 uv) {
    if (uDetailOn <= 0.0) return 0.0;
    vec2 q = detailQ(uv);
    vec2 e = smoothstep(0.0, 0.08, q) * smoothstep(1.0, 0.92, q);
    return uDetailOn * e.x * e.y;
  }
  float elevAt(vec2 uv, float w) {
    float g = texture(uElev, uv).r;
    return w > 0.0 ? mix(g, texture(uDetail, detailQ(uv)).r, w) : g;
  }

  float elevT(float h) { return 0.5 + sign(h) * sqrt(min(abs(h), 11000.0) / 11000.0) * 0.5; }
  vec3 elevColor(float h) {
    vec2 c = vec2(elevT(h), 0.5);
    return uStepped > 0.5 ? texture(uPalElevStep, c).rgb : texture(uPalElev, c).rgb;
  }
  // Colours below are written in sRGB, like CSS; the renderer works in linear light.
  vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }
  vec3 desaturate(vec3 c, float k) { return mix(c, vec3(dot(c, vec3(0.299, 0.587, 0.114))), k); }

  void main() {
    vec3 d = normalize(vDir);
    vec2 uv = dirToUv(d);
    float dw = detailW(uv);
    vec2 tx = mix(uTexel, uDetailTexel, dw); // step for slopes: the finest data in use here
    float h = elevAt(uv, dw);
    vec3 m = texture(uMask, uv).rgb;
    if (dw > 0.0) {
      // The water mask is coarser than the detail: let water reach a cell further, and the fine
      // height decide where the shore actually runs.
      vec2 mo = uMaskTexel * 1.2;
      vec3 m4 = max(max(texture(uMask, uv + vec2(mo.x, 0.0)).rgb, texture(uMask, uv - vec2(mo.x, 0.0)).rgb),
                    max(texture(uMask, uv + vec2(0.0, mo.y)).rgb, texture(uMask, uv - vec2(0.0, mo.y)).rgb));
      m.rg = mix(m.rg, max(m.rg, m4.rg), dw);
    }
    // The mask says which cells the sea can reach; the smoothly interpolated height decides where
    // inside them the shoreline runs, so coasts follow contours instead of the data's square cells.
    float aa = fwidth(h) * 0.7 + 0.5;
    float lake = smoothstep(0.0, 0.35, m.b) * smoothstep(aa, -aa, h);
    float water = max(smoothstep(0.0, 0.35, m.r) * smoothstep(uSea + aa, uSea - aa, h), lake);
    float ocean = smoothstep(0.0, 0.35, m.g) * smoothstep(aa, -aa, h);

    // Relief shading from the height field: slope in metres per metre, east and north.
    float lat = asin(clamp(d.y, -1.0, 1.0));
    float lon = atan(d.x, d.z);
    float cellY = PI * EARTH_M * tx.y;
    float cellX = max(2.0 * PI * EARTH_M * tx.x * cos(lat), 2.0 * PI * EARTH_M * tx.y * 0.05);
    float hE = elevAt(uv + vec2(tx.x, 0.0), dw);
    float hW = elevAt(uv - vec2(tx.x, 0.0), dw);
    float hN = elevAt(uv - vec2(0.0, tx.y), dw);
    float hS = elevAt(uv + vec2(0.0, tx.y), dw);
    vec3 east = vec3(cos(lon), 0.0, -sin(lon));
    vec3 north = vec3(-sin(lat) * sin(lon), cos(lat), -sin(lat) * cos(lon));
    float k = mix(2.5 + uExag * 0.42, 1.2 + uExag * 0.3, dw); // fine data has steeper slopes
    vec3 nLand = normalize(d - k * ((hE - hW) / (2.0 * cellX) * east + (hN - hS) / (2.0 * cellY) * north));
    vec3 nSea = normalize(d - 0.35 * k * ((hE - hW) / (2.0 * cellX) * east + (hN - hS) / (2.0 * cellY) * north));

    vec3 L = normalize(uLight);
    vec3 V = normalize(uCamPos - vWorld);
    float diffLand = max(dot(nLand, L), 0.0);
    float diffSea = max(dot(nSea, L), 0.0);
    float diffFlat = max(dot(d, L), 0.0);
    // Cavity: valleys a touch darker and ridges lighter than their surroundings, so mountains stand out.
    vec2 o3 = tx * 3.5;
    float hRing = (elevAt(uv + vec2(o3.x, 0.0), dw) + elevAt(uv - vec2(o3.x, 0.0), dw)
                 + elevAt(uv + vec2(0.0, o3.y), dw) + elevAt(uv - vec2(0.0, o3.y), dw)) * 0.25;
    float cavity = clamp((h - hRing) / mix(450.0, 220.0, dw), -1.0, 1.0) * step(0.0, h);
    float shadeLand = (0.30 + 0.88 * diffLand) * (1.0 + 0.22 * cavity);
    float shadeSea = 0.38 + 0.75 * diffSea;

    vec3 col;
    float isWaterSurface = 0.0;

    if (uMode == 0) {
      // Sea level: muted land, today's sea in blues, newly drowned land glowing like embers.
      vec3 land = desaturate(texture(uPalElev, vec2(elevT(max(h, 1.0)), 0.5)).rgb, 0.45) * 0.85 * shadeLand;
      vec3 shelf = srgb(vec3(0.85, 0.74, 0.52)) * shadeLand;
      float depth = max(uSea - h, 0.0);
      vec3 sea = mix(srgb(vec3(0.20, 0.45, 0.60)), srgb(vec3(0.04, 0.10, 0.22)), smoothstep(0.0, 4500.0, depth)) * (0.55 + 0.5 * diffFlat);
      vec3 flood = mix(srgb(vec3(1.0, 0.62, 0.25)), srgb(vec3(0.80, 0.20, 0.08)), smoothstep(0.0, 250.0, depth));
      flood = mix(flood * (0.6 + 0.5 * diffLand), land, 0.12);
      vec3 dry = mix(land, shelf, ocean);
      // Ember colours only for land the raised sea has newly reached, never for today's sea or lakes.
      float newly = clamp(smoothstep(0.0, 0.35, m.r) - smoothstep(0.0, 0.35, m.g), 0.0, 1.0) * (1.0 - smoothstep(0.0, 0.35, m.b));
      vec3 wet = mix(sea, flood, newly * (1.0 - ocean));
      col = mix(dry, wet, water);
      isWaterSurface = water;
    } else if (uMode == 1) {
      // Elevation: land and sea floor alike, both shaded.
      float hh = ocean > 0.5 ? h : max(h, 1.0);
      vec3 base = elevColor(hh);
      col = base * mix(shadeLand, shadeSea, ocean);
    } else if (uMode == 3) {
      // History: a dark, quiet Earth under species ranges, ice sheets or people.
      vec4 ov = texture(uOverlay, uv);
      vec3 land = desaturate(texture(uPalElev, vec2(elevT(max(h, 1.0)), 0.5)).rgb, 0.6) * 0.42 * shadeLand;
      float depth = max(uSea - h, 0.0);
      vec3 sea = mix(srgb(vec3(0.07, 0.13, 0.19)), srgb(vec3(0.02, 0.04, 0.08)), smoothstep(0.0, 4500.0, depth)) * (0.6 + 0.45 * diffFlat);
      land = mix(land, ov.rgb * (0.75 + 0.35 * diffLand), ov.a);
      col = mix(land, sea, water);
      isWaterSurface = water;
    } else if (uMode == 4) {
      // Map: a political map, countries in soft colours over gentle relief, seas in light blues.
      vec4 pc = texture(uPolit, uv);
      vec3 base = mix(srgb(vec3(0.86, 0.83, 0.76)), srgb(pc.rgb), pc.a);
      vec3 land = base * (0.58 + 0.5 * diffLand) * (1.0 + 0.14 * cavity);
      float wet = max(ocean, lake);
      float depth = max(-h, 0.0);
      vec3 sea = mix(srgb(vec3(0.62, 0.78, 0.89)), srgb(vec3(0.20, 0.38, 0.62)), smoothstep(0.0, 5500.0, depth)) * (0.72 + 0.32 * diffFlat);
      col = mix(land, sea, wet);
      isWaterSurface = wet * 0.4;
    } else if (uMode == 5) {
      // Animals: a dark, quiet night-blue Earth so the swarms glow.
      vec3 land = desaturate(texture(uPalElev, vec2(elevT(max(h, 1.0)), 0.5)).rgb, 0.7) * 0.36 * shadeLand;
      float wet = max(ocean, lake);
      float depth = max(-h, 0.0);
      vec3 sea = mix(srgb(vec3(0.06, 0.11, 0.21)), srgb(vec3(0.02, 0.04, 0.10)), smoothstep(0.0, 4500.0, depth)) * (0.6 + 0.45 * diffFlat);
      col = mix(land, sea, wet);
      isWaterSurface = wet * 0.35;
    } else if (uMode == 6) {
      // Crime: film noir. A black-and-silver Earth, land like wet pavement under a street lamp.
      float g = 0.055 + 0.05 * smoothstep(0.0, 3500.0, h);
      vec3 land = vec3(g) * shadeLand * 1.35;
      float wet = max(ocean, lake);
      float depth = max(-h, 0.0);
      vec3 sea = mix(vec3(0.016), vec3(0.006), smoothstep(0.0, 4500.0, depth)) * (0.6 + 0.45 * diffFlat);
      col = mix(land, sea, wet);
      isWaterSurface = wet * 0.55;
    } else {
      // Temperature, with a lighter touch of relief on land.
      float t = texture(uTemp, uv).r;
      vec3 base = texture(uPalTemp, vec2(clamp((t + 45.0) / 90.0, 0.0, 1.0), 0.5)).rgb;
      float shade = mix(0.55 + 0.55 * diffLand, 0.62 + 0.42 * diffFlat, ocean);
      col = base * shade * mix(1.0, 0.86, ocean);
    }

    // Rivers and lakes (Natural Earth). Derivatives come from a seamless coordinate so the texture's
    // mip level doesn't jump where longitude wraps around.
    vec2 gx = dFdx(uv), gy = dFdy(uv);
    gx.x -= floor(gx.x + 0.5); gy.x -= floor(gy.x + 0.5);
    vec2 wt = textureGrad(uWater, uv, gx, gy).rg;
    if (dw > 0.0) wt = mix(wt, texture(uDetailWater, detailQ(uv)).rg, dw);
    float onLand = (1.0 - water) * (1.0 - ocean) * uRivers;
    if (uMode != 2 && onLand > 0.0) {
      vec3 riverCol = uMode == 1 ? srgb(vec3(0.16, 0.38, 0.62)) : uMode == 6 ? vec3(0.035) : (uMode == 3 || uMode == 5) ? srgb(vec3(0.12, 0.26, 0.40)) : uMode == 4 ? srgb(vec3(0.30, 0.56, 0.80)) : srgb(vec3(0.26, 0.52, 0.70));
      vec3 lakeCol = uMode == 1 ? srgb(vec3(0.20, 0.45, 0.68)) : uMode == 6 ? vec3(0.012) : (uMode == 3 || uMode == 5) ? srgb(vec3(0.06, 0.11, 0.21)) : uMode == 4 ? srgb(vec3(0.52, 0.72, 0.88)) : srgb(vec3(0.20, 0.45, 0.60));
      lakeCol *= 0.6 + 0.45 * diffFlat;
      riverCol *= 0.65 + 0.4 * diffFlat;
      col = mix(col, riverCol, clamp(wt.r * 1.25, 0.0, 1.0) * onLand * 0.9);
      col = mix(col, lakeCol, wt.g * onLand);
      isWaterSurface = max(isWaterSurface, wt.g * onLand);
    }

    // Glint on open water.
    vec3 H = normalize(L + V);
    // In Crime mode a smaller, cold silver glint, like moonlight on a wet street.
    bool noir = uMode == 6;
    col += isWaterSurface * (noir ? vec3(0.78, 0.82, 0.9) : srgb(vec3(1.0, 0.92, 0.85))) * pow(max(dot(d, H), 0.0), noir ? 400.0 : 120.0) * (noir ? 0.16 : 0.25);

    // Soft rim towards the limb.
    float rim = 1.0 - max(dot(d, V), 0.0);
    col = mix(col, col * 0.55 + (noir ? vec3(0.06) : srgb(vec3(0.30, 0.38, 0.55))) * 0.25, pow(rim, 3.0) * 0.6);

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export const ATMOS_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const ATMOS_FRAG = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  uniform float uNoir;
  void main() {
    // Back faces: brightest just outside the globe's edge, fading to nothing at the shell's rim.
    // In Crime mode (uNoir = 1) the glow turns a dim silver.
    float i = pow(smoothstep(0.0, 0.37, -dot(vNormal, vView)), 2.2) * mix(0.85, 0.45, uNoir);
    vec3 c = mix(mix(vec3(0.35, 0.55, 0.95), vec3(1.0, 0.62, 0.38), 0.18), vec3(0.8, 0.8, 0.82), uNoir);
    gl_FragColor = vec4(c * i, i);
  }
`;
