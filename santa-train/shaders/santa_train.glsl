// Santa Train on a Rainy Day — core shader (shared by TouchDesigner, web preview, offline renderer)
//
// Uniforms expected (declared by the wrapper):
//   iTime        seconds
//   iResolution  output size in pixels
//   uMode        0 = circular porthole (DirectLight 1920x1904), 1 = ceiling vista-dome (CarbonLight 3840x1600)
//   uTravel      distance travelled along the track (integrate speed; ~0.18 * seconds is a gentle ride)
//   uRain        0..1 amount of rain on the glass
//   uAudio       0..1 audio level (bulbs, Bay Lights and droplets shimmer)
//   uBright      overall exposure (1 = default)

#define PI 3.14159265359
#define TAU 6.28318530718

const float HZ = -0.12;      // horizon height in band coordinates
const float PERIOD = 18.0;   // length of the Bay Area loop (landmark layer)

// ---------------------------------------------------------------- utils
float sst(float a, float b, float x) { float k = clamp((x - a) / (b - a), 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 hash31(float p) { vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xxy + p3.yzz) * p3.zyx); }
float noise1(float x) { float i = floor(x); float f = fract(x); return mix(hash11(i), hash11(i + 1.0), f * f * (3.0 - 2.0 * f)); }
float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }

// soft spot light with energy kept roughly constant when blurred
float spot(vec2 d, float r, float bl) { float R = r + bl; return sst(R, 0.0, length(d)) * (r * r) / (R * R); }

vec3 bulbColor(float h) {
    float i = floor(fract(h) * 5.0);
    if (i < 0.5) return vec3(1.0, 0.10, 0.06);   // red
    if (i < 1.5) return vec3(0.10, 0.85, 0.25);  // green
    if (i < 2.5) return vec3(1.0, 0.62, 0.12);   // gold
    if (i < 3.5) return vec3(0.18, 0.38, 1.0);   // blue
    return vec3(1.0, 0.28, 0.55);                // pink
}

// ---------------------------------------------------------------- complex / hyperbolic maps
vec2 cmul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 cdiv(vec2 a, vec2 b) { return vec2(a.x * b.x + a.y * b.y, a.y * b.x - a.x * b.y) / dot(b, b); }
vec2 clog(vec2 z) { return vec2(log(length(z)), atan(z.y, z.x)); }
// Poincare disk -> band model (strip |Im w| < 1). A train ride is a translation along Re w.
vec2 diskToBand(vec2 z) {
    float l = length(z);
    if (l > 0.9995) z *= 0.9995 / l;
    return (2.0 / PI) * clog(cdiv(vec2(1.0, 0.0) + z, vec2(1.0, 0.0) - z));
}

// screen (height-normalised, y in [-1,1]) -> band coordinates of the hyperbolic Bay
const float GLASS_R = 0.845;
vec2 viewToBand(vec2 s, bool porthole, float t) {
    if (porthole) {
        float a = 0.018 * sin(t * 0.7) + 0.008 * sin(t * 1.9);   // the carriage gently rocks
        vec2 z = s / GLASS_R;
        z = vec2(cos(a) * z.x - sin(a) * z.y, sin(a) * z.x + cos(a) * z.y);
        return diskToBand(z);
    }
    // ceiling: upper half-plane; the horizon is the geodesic arch from (-1,0) to (1,0)
    vec2 q = vec2(s.x * 0.66, (s.y + 1.0) * 0.66 + 0.002);
    vec2 z = cdiv(q - vec2(0.0, 1.0), q + vec2(0.0, 1.0));
    return diskToBand(cmul(vec2(0.0, 1.0), z));
}

// ---------------------------------------------------------------- the Bay (band coordinates)
float ridge(float x, float s) {
    return 0.55 * noise1(x * 1.1 + s) + 0.28 * noise1(x * 2.3 + s * 1.7) + 0.12 * noise1(x * 5.1 + s * 3.1) + 0.05 * noise1(x * 11.0 + s);
}

vec3 houseLights(vec2 p, float bl, float dens, float t) {
    vec2 sc = vec2(18.0, 34.0);
    vec2 g = p * sc;
    vec3 acc = vec3(0.0);
    vec2 base = floor(g - 0.5);
    for (int j = 0; j < 4; j++) {
        vec2 id = base + vec2(float(j - (j / 2) * 2), float(j / 2));
        float h = hash21(id);
        if (h < dens) {
            vec2 c = id + 0.25 + 0.5 * vec2(hash21(id + 7.1), hash21(id + 3.3));
            vec3 lc = mix(vec3(1.0, 0.70, 0.35), vec3(1.0, 0.88, 0.75), hash21(id + 1.7));
            if (hash21(id + 9.0) > 0.8) lc = bulbColor(hash21(id + 5.0)) * 1.3;
            acc += lc * spot((g - c) / sc, 0.0032, bl) * (0.85 + 0.15 * sin(t * 2.0 + h * 50.0));
        }
    }
    return acc;
}

vec3 sky(vec2 w, float T, float t) {
    float hy = max(w.y - HZ, 0.0);
    vec3 c = mix(vec3(0.42, 0.17, 0.26), vec3(0.10, 0.08, 0.24), sst(0.0, 0.28, hy));
    c = mix(c, vec3(0.012, 0.018, 0.055), sst(0.22, 0.9, hy));
    float cl = fbm(vec2(w.x * 0.55 + T * 0.04 + t * 0.01, w.y * 2.2 - t * 0.012));
    c = mix(c, c * 0.55 + vec3(0.10, 0.08, 0.13), sst(0.35, 0.75, cl) * 0.8);
    c += vec3(0.30, 0.11, 0.05) * exp(-hy * 9.0) * (0.55 + 0.45 * cl);
    return c;
}

float cableY(float x, float a0, float t1, float t2, float a1, float deck, float top) {
    if (x < a0 || x > a1) return -10.0;
    if (x < t1) { float u = (x - a0) / (t1 - a0); return mix(deck, top, u * u); }
    if (x < t2) { float m = 0.5 * (t1 + t2); float u = (x - m) / (t2 - m); return deck + 0.012 + (top - deck - 0.012) * u * u; }
    float u = (a1 - x) / (a1 - t2); return mix(deck, top, u * u);
}

void goldenGate(float x, float y, float bl, float t, inout vec3 col) {
    if (x < -0.6 || x > 4.2) return;
    float deck = HZ + 0.045, top = HZ + 0.34;
    float t1 = 0.7, t2 = 2.7, a0 = -0.4, a1 = 3.8;
    vec3 orange = vec3(0.85, 0.20, 0.06);
    float cy = cableY(x, a0, t1, t2, a1, deck, top);
    float sp = abs(fract(x / 0.045) - 0.5) * 0.045;
    float susp = sst(0.0012 + bl, 0.0, sp) * step(deck, y) * step(y, cy);
    col = mix(col, orange * 0.4, susp * mix(0.6, 0.15, sst(0.0, 0.004, bl)));
    col = mix(col, orange * 0.7, sst(0.0035 + bl, 0.0, abs(y - cy)));
    float on = step(a0, x) * step(x, a1);
    col = mix(col, orange * 0.3, sst(bl, -bl, abs(y - deck + 0.004) - 0.008) * on);
    for (int i = 0; i < 2; i++) {
        float tx = i == 0 ? t1 : t2;
        float hw = mix(0.022, 0.014, clamp((y - HZ) / (top - HZ), 0.0, 1.0));
        float tw = sst(bl, -bl, max(abs(x - tx) - hw, y - top));
        float band = step(0.72, fract((y - HZ) * 26.0)) * 0.35 * sst(0.006, 0.0, bl);
        vec3 tc = orange * (0.45 + 0.9 * exp(-(y - HZ) * 7.0)) * (1.0 - band);
        col = mix(col, tc, tw);
        float b8 = 0.5 + 0.5 * sin(t * 2.4 + float(i) * 1.3);
        col += vec3(1.0, 0.08, 0.04) * spot(vec2(x - tx, y - top - 0.008), 0.0045, bl) * (0.6 + 3.0 * b8 * b8);
    }
    col += vec3(1.0, 0.70, 0.35) * spot(vec2((fract(x / 0.06) - 0.5) * 0.06, y - deck - 0.012), 0.002, bl) * on * 1.6;
    float carsA = pow(noise1(x * 38.0 - t * 5.0), 8.0);
    float carsB = pow(noise1(x * 38.0 + t * 5.0 + 50.0), 8.0);
    float lane = sst(0.0025 + bl, 0.0, abs(y - deck - 0.001));
    col += (vec3(1.0, 0.95, 0.8) * carsA + vec3(1.0, 0.08, 0.04) * carsB) * 3.0 * lane * on;
}

void alcatraz(float x, float y, float bl, float t, inout vec3 col) {
    float lx = x - 5.5;
    if (abs(lx) > 2.0) return;
    float isl = HZ + 0.035 * sqrt(max(0.0, 1.0 - (lx / 0.32) * (lx / 0.32))) + 0.014 * step(abs(lx + 0.05), 0.09);
    col = mix(col, vec3(0.05, 0.045, 0.09), sst(bl, -bl, y - isl) * step(abs(lx), 0.32));
    float lh = HZ + 0.08;
    col = mix(col, vec3(0.12, 0.11, 0.14), sst(bl, -bl, max(abs(lx - 0.1) - 0.004, y - lh)));
    float ang = t * 0.9;
    float flash = pow(max(cos(ang), 0.0), 24.0);
    vec2 d = vec2(lx - 0.1, y - lh - 0.005);
    col += vec3(1.0, 0.95, 0.8) * spot(d, 0.0045, bl) * (0.8 + 5.0 * flash);
    float side = sin(ang);
    float along = d.x * sign(side);
    float al = max(along, 0.0);
    float beam = exp(-abs(d.y) * 90.0 / (1.0 + al * 3.0)) * step(0.0, along) * exp(-al * 1.2) * abs(side);
    col += vec3(0.9, 0.85, 0.7) * beam * 0.28;
}

void skyline(float x, float y, float bl, float t, float au, inout vec3 col) {
    if (x < -0.3 || x > 3.5) return;
    float env = sst(-0.2, 1.0, x) * sst(3.4, 2.2, x);
    float cw = 0.06;
    float id = floor(x / cw);
    float lx = fract(x / cw);
    float hh = HZ + 0.02 + env * (0.04 + 0.13 * pow(hash11(id * 1.7 + 3.0), 1.5));
    float bw = 0.4 + 0.55 * hash11(id * 2.3);
    float b = sst(bl, -bl, max((abs(lx - 0.5) - bw * 0.5) * cw, y - hh));
    vec3 bc = vec3(0.06, 0.05, 0.10) + vec3(0.05, 0.03, 0.04) * hash11(id);
    vec2 wg = vec2(x * 160.0, (y - HZ) * 190.0);
    vec2 wid = floor(wg);
    float lit = step(0.6, hash21(wid + id * 13.0)) * sst(0.42, 0.3, abs(fract(wg.x) - 0.5)) * sst(0.42, 0.28, abs(fract(wg.y) - 0.5));
    vec3 wc = mix(vec3(1.0, 0.70, 0.36), vec3(0.8, 0.85, 1.0), step(0.75, hash21(wid * 1.3)));
    bc += wc * mix(lit, 0.13, sst(0.0012, 0.005, bl)) * 0.9;
    col = mix(col, bc, b);
    // Transamerica Pyramid
    float tp = HZ + 0.27;
    float u = clamp((tp - y) / (tp - HZ), 0.0, 1.0);
    vec3 pc = vec3(0.11, 0.10, 0.15) + vec3(1.0, 0.8, 0.5) * 0.18 * mix(step(0.55, fract((y - HZ) * 150.0)), 0.45, sst(0.001, 0.004, bl));
    col = mix(col, pc, sst(bl, -bl, max(abs(x - 1.2) - 0.036 * u, y - tp)));
    col += vec3(1.0, 0.15, 0.1) * spot(vec2(x - 1.2, y - tp - 0.006), 0.003, bl) * (0.7 + 0.5 * sin(t * 3.0));
    // Salesforce Tower with its LED crown
    float st = HZ + 0.30;
    float hw = 0.03 * (1.0 - 0.25 * clamp((y - HZ) / (st - HZ), 0.0, 1.0));
    float ax = abs(x - 1.9);
    float topc = st - (ax / 0.03) * (ax / 0.03) * 0.025;
    float sm = sst(bl, -bl, max(ax - hw, y - topc));
    vec3 sc = vec3(0.10, 0.10, 0.14) + vec3(0.7, 0.8, 1.0) * 0.12 * mix(step(0.5, fract((y - HZ) * 170.0)), 0.5, sst(0.001, 0.004, bl));
    float crown = sst(st - 0.06, st - 0.045, y);
    vec3 cc = bulbColor(floor((y - t * 0.03) * 40.0) * 0.2 + floor(t * 0.25) * 0.2) * (1.2 + au);
    col = mix(col, mix(sc, cc, crown * 0.85), sm);
}

void bayBridge(float x, float y, float bl, float t, float au, inout vec3 col) {
    if (x < -0.3 || x > 4.9) return;
    float deck = HZ + 0.05, top = HZ + 0.22;
    float cy = max(cableY(x, 0.0, 0.6, 1.7, 2.3, deck, top), cableY(x, 2.3, 2.9, 4.0, 4.6, deck, top));
    vec3 grey = vec3(0.32, 0.33, 0.38);
    float on = step(0.0, x) * step(x, 4.6);
    float sp = abs(fract(x / 0.03) - 0.5) * 0.03;
    float hang = step(deck, y) * step(y, cy);
    // The Bay Lights: LEDs on every suspender cable, rippling
    float wave = pow(0.5 + 0.5 * sin(x * 9.0 - t * 1.3 + sin(y * 40.0 + t * 0.7) * 0.6), 8.0);
    float sparkle = step(0.985, hash21(vec2(floor(x / 0.03), floor(y * 160.0 + t * 3.0))));
    float led = sst(0.0014 + bl, 0.0, sp) * hang * (0.25 + (1.6 + 2.0 * au) * wave + 1.5 * sparkle);
    col += vec3(0.85, 0.9, 1.0) * led * mix(1.0, 0.35, sst(0.0, 0.004, bl));
    col = mix(col, grey * 0.8, sst(0.003 + bl, 0.0, abs(y - cy)));
    col = mix(col, grey * 0.35, sst(bl, -bl, abs(y - deck + 0.006) - 0.01) * on);
    float tws[5] = float[5](0.6, 1.7, 2.9, 4.0, 2.3);
    for (int i = 0; i < 5; i++) {
        float tx = tws[i];
        float th = i == 4 ? deck + 0.05 : top;
        float hw = i == 4 ? 0.04 : 0.012;
        float tw = sst(bl, -bl, max(abs(x - tx) - hw, y - th));
        col = mix(col, grey * (0.45 + 0.6 * exp(-(y - HZ) * 8.0)), tw);
        col += vec3(1.0, 0.1, 0.05) * spot(vec2(x - tx, y - th - 0.006), 0.0035, bl) * (0.6 + 0.6 * sin(t * 2.0 + float(i)));
    }
    col += vec3(1.0, 0.68, 0.3) * spot(vec2((fract(x / 0.05) - 0.5) * 0.05, y - deck - 0.006), 0.0018, bl) * on * 1.4;
}

void ferry(float x, float y, float bl, float t, inout vec3 col) {
    float lx = x;
    if (abs(lx) > 0.2) return;
    float hull = sst(bl, -bl, max(abs(lx) - 0.09 + (HZ + 0.006 - y) * 2.0, abs(y - HZ - 0.008) - 0.009));
    col = mix(col, vec3(0.06, 0.06, 0.09), hull);
    float win = step(0.5, fract(lx * 110.0)) * sst(0.003 + bl, 0.0, abs(y - HZ - 0.011)) * step(abs(lx), 0.07);
    col += vec3(1.0, 0.75, 0.4) * mix(win, 0.5 * sst(0.003 + bl, 0.0, abs(y - HZ - 0.011)) * step(abs(lx), 0.07), sst(0.0, 0.004, bl)) * 1.2;
    col += vec3(0.1, 1.0, 0.2) * spot(vec2(lx - 0.05, y - HZ - 0.025), 0.002, bl) + vec3(1.0, 0.1, 0.1) * spot(vec2(lx + 0.05, y - HZ - 0.025), 0.002, bl);
}

vec3 above(vec2 w, float T, float t, float bl, float au) {
    vec3 col = sky(w, T, t);
    vec3 hor = vec3(0.30, 0.14, 0.20);
    // far ridges (Marin / East Bay), slow parallax
    float xf = w.x + T * 0.25;
    float hf = HZ + 0.03 + 0.17 * ridge(xf * 0.8, 3.0);
    float mf = sst(bl, -bl, w.y - hf);
    col = mix(col, mix(vec3(0.12, 0.10, 0.20), hor, 0.45), mf);
    col += houseLights(vec2(xf, w.y), bl, 0.10, t) * mf * sst(hf, hf - 0.03, w.y) * 0.6;
    // fog rolling over the hills
    float fg = fbm(vec2(xf * 0.6 - t * 0.02, w.y * 7.0));
    col = mix(col, vec3(0.26, 0.19, 0.26), sst(0.45, 0.85, fg) * sst(HZ + 0.28, HZ + 0.10, w.y) * 0.55);
    // nearer hills
    float xn = w.x + T * 0.55;
    float hn = HZ + 0.01 + 0.10 * ridge(xn * 1.3, 11.0);
    float mn = sst(bl, -bl, w.y - hn);
    col = mix(col, vec3(0.05, 0.05, 0.10), mn);
    col += houseLights(vec2(xn, w.y) * 1.3, bl, 0.22, t) * mn * 0.9;
    // landmarks
    const float LS = 1.6;
    float xl = mod(w.x + T, PERIOD * LS) / LS;
    float yl = HZ + (w.y - HZ) / LS;
    float bll = bl / LS;
    goldenGate(xl - 0.8, yl, bll, t, col);
    alcatraz(xl, yl, bll, t, col);
    skyline(xl - 6.4, yl, bll, t, au, col);
    bayBridge(xl - 10.6, yl, bll, t, au, col);
    ferry(mod(w.x + T * 0.8 - t * 0.03, 9.0) - 4.5, w.y, bl, t, col);
    return col;
}

vec3 bayView(vec2 w, float T, float t, float bl, float au) {
    vec3 col;
    if (w.y >= HZ) {
        col = above(w, T, t, bl, au);
    } else {
        float d = HZ - w.y;
        float xw = w.x + T * 0.6;
        float n = noise(vec2(xw * 6.0, d * 55.0 - t * 1.2)) - 0.5;
        vec2 rw = vec2(w.x + n * 0.035 * (0.2 + d * 3.0), HZ + 0.002 + d * 0.7);
        vec3 r = above(rw, T, t, bl + 0.003 + d * 0.04, au);
        col = mix(r * vec3(0.55, 0.6, 0.78), vec3(0.015, 0.025, 0.06), sst(0.0, 0.8, d));
        col += vec3(0.5, 0.55, 0.7) * pow(noise(vec2(xw * 70.0, d * 260.0 + t * 4.0)), 14.0) * 0.6 * sst(0.0, 0.05, d);
    }
    // bokeh of passing street lamps (out of focus, fast)
    float xb = w.x + T * 2.0;
    float cb = floor(xb / 2.6);
    vec2 lb = vec2((fract(xb / 2.6) - 0.5) * 2.6, w.y - (HZ + 0.15 + 0.06 * hash11(cb)));
    float rb = 0.05;
    float on = step(0.35, hash11(cb * 3.0));
    col += vec3(1.0, 0.52, 0.18) * (sst(rb + bl + 0.012, rb - 0.012, length(lb)) * 0.28 + 0.12 * exp(-length(lb) * 14.0)) * on;
    // Caltrain catenary poles and wire flashing past
    float xp = w.x + T * 3.0;
    float pdx = abs((fract(xp / 4.5) - 0.5) * 4.5);
    float ptop = HZ + 0.5;
    float pole = sst(0.009 + bl, 0.004, pdx) * step(w.y, ptop);
    float arm = sst(0.004 + bl, 0.0, abs(w.y - ptop + 0.03)) * step(pdx, 0.12);
    float fw = fract(xp / 4.5);
    float wire = sst(0.0025 + bl, 0.0, abs(w.y - (ptop - 0.06 + 0.025 * 4.0 * fw * (1.0 - fw) * -1.0)));
    float sil = max(max(pole, arm), wire * 0.45);
    col = mix(col, vec3(0.03, 0.025, 0.03) + vec3(0.10, 0.05, 0.02) * sst(0.009, 0.0, pdx), sil * 0.85);
    return col;
}

// ---------------------------------------------------------------- droplets on the glass
struct Drop { vec2 off; vec2 v; float mask; float trail; float orn; float id; };

Drop noDrop() { Drop d; d.off = vec2(0.0); d.v = vec2(0.0); d.mask = 0.0; d.trail = 0.0; d.orn = 0.0; d.id = 0.0; return d; }

void takeDrop(inout Drop a, Drop b) {
    float tr = max(a.trail, b.trail);
    if (b.mask > a.mask) a = b;
    a.trail = tr;
}

Drop beadLayer(vec2 s, float t, float cs, float seed, float px, float ornChance, float dens) {
    Drop o = noDrop();
    vec2 g = s / cs;
    vec2 id = floor(g);
    vec2 lc = fract(g) - 0.5;
    vec3 h = hash31(dot(id, vec2(127.1, 311.7)) + seed);
    float on = step(1.0 - uRain * dens, h.z);
    float rb = 0.14 + 0.22 * h.y;
    float life = fract(t * (0.015 + 0.03 * h.y) + h.x);
    float r = rb * sst(0.0, 0.04, life) * sst(1.0, 0.75, life) * on;
    if (r < 0.02) return o;
    vec2 c = (h.xy - 0.5) * (1.0 - 2.0 * rb);
    vec2 v = (lc - c) / r;
    float d = length(v);
    o.mask = sst(1.0, 1.0 - 2.0 * px / (r * cs), d);
    o.v = v;
    o.off = -v * r * cs * 3.5;
    o.id = hash11(h.x * 91.7 + seed);
    o.orn = step(1.0 - ornChance, o.id);
    return o;
}

float pathX(float y, float col, float h, float cw, float r) {
    return (col + 0.5) * cw + (0.5 * cw - r) * 0.8 * sin(y * 7.0 + h * 20.0) * sin(y * 2.3 + h * 7.0);
}

Drop slideLayer(vec2 s, float t, float cw, float seed, float px) {
    Drop o = noDrop();
    float col = floor(s.x / cw);
    float h = hash11(col * 1.37 + seed);
    if (h > 0.75 * uRain) return o;
    float rate = 0.05 + 0.07 * hash11(col * 7.31 + seed);
    float ph = t * rate + h * 13.0;
    float cyc = floor(ph);
    float f = fract(ph);
    f += 0.045 * sin(TAU * f * 5.0);
    float r = cw * (0.16 + 0.10 * hash11(cyc * 3.1 + col + seed));
    float hy = 1.15 - f * 2.4;
    float hx = pathX(hy, col, h, cw, r);
    vec2 v = (s - vec2(hx, hy)) / r;
    v.y *= v.y > 0.0 ? 0.7 : 1.0;
    o.mask = sst(1.0, 1.0 - 2.0 * px / r, length(v));
    o.v = v;
    o.off = -v * r * 3.5;
    o.id = hash11(cyc * 13.1 + col);
    float up = s.y - hy;
    float tl = 0.5 + 0.4 * h;
    float tx = abs(s.x - pathX(s.y, col, h, cw, r));
    float tw = r * 0.55 * sst(tl, 0.0, up);
    o.trail = step(0.0, up) * sst(tw + px, tw * 0.5, tx) * sst(tl, 0.0, up);
    if (up > r && up < tl) {
        float bs = 0.035;
        float bid = floor(s.y / bs);
        float bh = hash11(bid * 3.7 + col * 11.3 + cyc * 1.9);
        float by = (bid + 0.5) * bs;
        float br = r * 0.38 * bh * sst(tl, 0.0, by - hy);
        if (bh > 0.45 && by - hy > r && br > 0.002) {
            vec2 bv = (s - vec2(pathX(by, col, h, cw, r) + (bh - 0.7) * r * 0.5, by)) / br;
            float bm = sst(1.0, 1.0 - 2.0 * px / br, length(bv));
            if (bm > o.mask) { o.mask = bm; o.v = bv; o.off = -bv * br * 3.5; o.id = bh; }
        }
    }
    return o;
}

// drop of water hanging from the tip of a Christmas bulb: swells, then falls
Drop hangDrop(vec2 s, vec2 tip, float k, float t, float px) {
    Drop o = noDrop();
    float h = hash11(k * 7.7 + 3.0);
    float ph = fract(t * (0.045 + 0.05 * h) + h);
    float rmax = 0.026 + 0.012 * hash11(k * 1.3);
    float r = rmax * sqrt(min(ph / 0.85, 1.0));
    vec2 c = tip - vec2(0.0, r * 1.05);
    float fall = max(ph - 0.85, 0.0) / 0.15;
    c.y -= 1.6 * fall * fall;
    vec2 v = (s - c) / max(r, 1e-4);
    v.y *= v.y > 0.0 ? 0.8 : 1.0;
    o.mask = sst(1.0, 1.0 - 2.0 * px / max(r, 1e-4), length(v)) * (1.0 - fall) * step(0.004, r);
    o.v = v;
    o.off = -v * r * 5.0;
    o.id = k * 0.618;
    o.orn = 1.0;
    return o;
}

// ---------------------------------------------------------------- string lights
const float NB = 32.0;     // bulbs around the porthole wreath
const float RB = 0.872;
const float SW = 0.2;      // ceiling garland bulb spacing

vec2 bulbPos(float k, bool porthole) {
    if (porthole) { float a = k * TAU / NB; return RB * vec2(cos(a), sin(a)); }
    float even = 1.0 - abs(mod(k, 2.0));
    return vec2(k * SW, mix(0.795, 0.855, even));
}

float bulbK(vec2 s, bool porthole) {
    if (porthole) return floor(atan(s.y, s.x) / (TAU / NB) + 0.5);
    return floor(s.x / SW + 0.5);
}

bool hangs(vec2 b, bool porthole) { return porthole ? b.y > 0.42 : true; }

float twinkle(float k, float t, float au) {
    float h = hash11(k * 3.3 + 1.0);
    return (0.7 + 0.3 * sin(t * (0.8 + h) + h * 30.0)) * (1.0 + au * 1.5 * step(0.5, fract(h * 7.0 + floor(t * 4.0) * 0.37)));
}

void drawBulbs(vec2 s, bool porthole, float t, float au, float px, inout vec3 col) {
    float k0 = bulbK(s, porthole);
    for (int j = -2; j <= 2; j++) {
        float k = k0 + float(j);
        vec2 b = bulbPos(k, porthole);
        vec3 bc = bulbColor(hash11(k * 0.71 + 9.0));
        float tw = twinkle(k, t, au);
        vec2 d = s - b;
        float d2 = dot(d, d);
        col += bc * tw * 0.00032 / (d2 + 0.00045);
        // socket
        col = mix(col, vec3(0.02, 0.06, 0.03), sst(px, -px, max(abs(d.x) - 0.007, abs(d.y - 0.016) - 0.006)));
        // C9 glass bulb, pointing down
        vec2 e = d / vec2(0.010, 0.016);
        float core = sst(1.0, 1.0 - 2.0 * px / 0.010, length(e));
        col = mix(col, bc * tw * 2.6 + vec3(0.45) * tw, core);
    }
}

// ---------------------------------------------------------------- frames
float sdHeart(vec2 p) {
    p.x = abs(p.x);
    if (p.y + p.x > 1.0) return length(p - vec2(0.25, 0.75)) - 0.35355;
    vec2 a = p - vec2(0.0, 1.0);
    vec2 b = p - 0.5 * max(p.x + p.y, 0.0);
    return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y);
}

vec3 bow(vec2 p, float px, vec3 col) {
    // red velvet bow centred at p = 0
    vec2 q = vec2(abs(p.x), p.y);
    float loopL = length((q - vec2(0.045, 0.012)) / vec2(0.05, 0.028)) - 1.0;
    float knot = length(p / vec2(0.016, 0.018)) - 1.0;
    float tail = max(abs(q.x - 0.02 - (-p.y) * 0.35) - 0.011, max(p.y, -p.y - 0.085));
    float m = sst(px * 30.0, -px * 30.0, min(min(loopL, knot), tail * 40.0));
    vec3 red = vec3(0.55, 0.02, 0.04) * (0.6 + 0.8 * sst(-1.0, 0.3, -loopL)) ;
    return mix(col, red, m);
}

void portholeFrame(vec2 s, float t, float px, inout vec3 col) {
    float r = length(s);
    float a = atan(s.y, s.x);
    vec2 cs = s / max(r, 1e-4);
    vec3 wood = vec3(0.07, 0.035, 0.02) * (0.8 + 0.4 * noise(cs * 3.0 + vec2(r * 80.0, 0.0)));
    col = mix(col, wood, sst(GLASS_R - px, GLASS_R + px, r));
    // brass rim
    float br = sst(0.016 + px, 0.016 - px, abs(r - GLASS_R - 0.014));
    vec3 brass = vec3(0.75, 0.50, 0.22) * (0.25 + 0.55 * pow(0.5 + 0.5 * cos(a - 2.2), 3.0) + 0.3 * sst(0.01, 0.0, abs(r - GLASS_R - 0.008)));
    col = mix(col, brass, br);
    // rivets
    float ra = TAU / 24.0;
    vec2 rv = s - (GLASS_R + 0.014) * vec2(cos(floor(a / ra + 0.5) * ra), sin(floor(a / ra + 0.5) * ra));
    col = mix(col, vec3(0.9, 0.7, 0.4), sst(0.0045, 0.0025, length(rv)) * br);
    // pine wreath
    float wob = 0.012 * (noise(cs * 6.0 + 11.0) - 0.5);
    float wm = sst(0.868, 0.878, r + wob) * sst(0.995, 0.975, r - wob);
    float nd = noise(s * 140.0) * noise(s * 55.0 + 4.0);
    vec3 green = vec3(0.02, 0.10, 0.045) * (0.3 + 2.2 * nd);
    col = mix(col, green, wm);
    // berries
    float ba = TAU / 52.0;
    float bk = floor(a / ba + 0.5);
    vec2 bp = (0.93 + 0.035 * (hash11(bk) - 0.5)) * vec2(cos(bk * ba + 0.03), sin(bk * ba + 0.03));
    float bm = sst(0.009, 0.006, length(s - bp)) * step(0.55, hash11(bk * 2.1));
    col = mix(col, vec3(0.6, 0.02, 0.03) + vec3(0.6) * sst(0.004, 0.0, length(s - bp - vec2(-0.003, 0.003))), bm);
    // bow at the top
    col = bow((s - vec2(0.0, 0.93)) * 1.6, px * 1.6, col);
    col *= sst(1.0 + px, 1.0 - px, r);
}

void ceilingFrame(vec2 s, float t, float px, inout vec3 col) {
    float halfW = iResolution.x / iResolution.y;
    // vista-dome mullions
    float mx = s.x - floor(s.x / 0.8 + 0.5) * 0.8;
    float mull = sst(0.022 + px, 0.022 - px, abs(mx));
    vec3 metal = vec3(0.05, 0.035, 0.03) + vec3(0.35, 0.22, 0.10) * sst(0.02, 0.0, abs(mx + 0.01)) * 0.5;
    col = mix(col, metal, mull);
    // top & bottom rails
    float rail = sst(0.9 - px, 0.9 + px, abs(s.y));
    vec3 wood = vec3(0.08, 0.04, 0.02) * (0.7 + 0.5 * noise(vec2(s.x * 30.0, s.y * 300.0)));
    col = mix(col, wood, rail);
    col = mix(col, vec3(0.7, 0.48, 0.2) * 0.6, sst(0.008 + px, 0.008 - px, abs(abs(s.y) - 0.905)));
    // pine garland along both rails
    float wob = 0.02 * (noise(vec2(s.x * 12.0, sign(s.y))) - 0.5);
    float gm = sst(0.86, 0.875, abs(s.y) + wob) * sst(0.97, 0.95, abs(s.y) - wob);
    float nd = noise(vec2(s.x * 220.0, s.y * 160.0)) * noise(vec2(s.x * 90.0 + 4.0, s.y * 70.0));
    col = mix(col, vec3(0.02, 0.10, 0.045) * (0.3 + 2.2 * nd), gm);
    // swagged wire carrying the bulbs
    float u = s.x / (2.0 * SW);
    float f = fract(u);
    float wy = 0.855 - 0.06 * 4.0 * f * (1.0 - f);
    col = mix(col, vec3(0.02, 0.05, 0.02), sst(0.003 + px, 0.0, abs(s.y - wy)) * step(wy - 0.1, s.y));
    // bows on the mullions
    col = bow((vec2(mx, s.y - 0.9)) * 1.6, px * 1.6, col);
    col = bow((vec2(mx, -s.y - 0.9)) * 1.6, px * 1.6, col);
    col *= sst(halfW + px, halfW - px * 4.0, abs(s.x));
}

// ---------------------------------------------------------------- main
vec3 render(vec2 fragCoord) {
    float t = iTime;
    bool porthole = uMode < 0.5;
    float au = clamp(uAudio, 0.0, 1.0);
    vec2 s = (fragCoord - 0.5 * iResolution) / (0.5 * iResolution.y);
    float px = 2.0 / iResolution.y;

    vec2 w0 = viewToBand(s, porthole, t);
    float foot = length(fwidth(w0));

    // water on the glass
    Drop dr = noDrop();
    takeDrop(dr, beadLayer(s, t, 0.12, 1.0, px, 0.4, 0.6));
    takeDrop(dr, beadLayer(s + 0.031, t * 1.3, 0.055, 7.0, px, 0.0, 0.35));
    takeDrop(dr, slideLayer(s, t, 0.16, 3.0, px));
    takeDrop(dr, slideLayer(s + vec2(0.07, 0.0), t * 0.8, 0.27, 9.0, px));
    float kb = bulbK(s, porthole);
    for (int j = -1; j <= 1; j++) {
        float k = kb + float(j);
        vec2 b = bulbPos(k, porthole);
        if (uRain > 0.1 && hangs(b, porthole)) takeDrop(dr, hangDrop(s, b - vec2(0.0, 0.016), k, t, px));
    }

    float heart = 0.0;
    if (porthole) {
        float hp = fract(t / 46.0);
        float vis = sst(0.02, 0.12, hp) * sst(0.8, 0.55, hp);
        vec2 q = (s - vec2(0.34, -0.62)) / 0.2;
        q = vec2(q.x * 0.985 + q.y * 0.17, -q.x * 0.17 + q.y * 0.985);
        heart = sst(0.012 + px, 0.012 - px, abs(sdHeart(q)) * 0.2) * vis;
    }
    float clearG = max(max(dr.mask, dr.trail), heart);

    vec2 sv = s + dr.off * dr.mask;
    vec2 w = viewToBand(sv, porthole, t);
    float glassBlur = 0.014 * mix(1.0, 0.0, clearG) * (0.5 + 0.5 * uRain);
    float bl = foot * (1.0 + glassBlur / px) * mix(1.0, 3.0, dr.mask) + 1e-5;

    vec3 col = bayView(w, uTravel, t, bl, au);

    // rain falling outside
    vec2 rs = sv; rs.x += rs.y * 0.18;
    vec2 rg = vec2(rs.x * 70.0, rs.y * 3.0 + t * 7.0);
    float rh = hash11(floor(rg.x) + 0.5);
    float ry = fract(rg.y + rh * 10.0);
    float streak = sst(0.35, 0.0, abs(fract(rg.x) - 0.5)) * sst(0.0, 0.1, ry) * sst(0.4, 0.1, ry) * step(1.0 - 0.45 * uRain, rh);
    col += vec3(0.55, 0.6, 0.8) * streak * 0.07;

    // condensation and warm interior reflection on the glass
    vec3 fogCol = vec3(0.085, 0.065, 0.075);
    col = mix(col, fogCol, 0.14 * (1.0 - clearG) * (0.4 + 0.6 * uRain));
    col += vec3(0.05, 0.028, 0.012) * (porthole ? sst(0.2, 0.85, length(s)) : sst(0.3, 0.9, abs(s.y)));

    // droplet shading: dark refractive rim, ornament glass tint, highlights
    float rr = length(dr.v);
    float edge = sst(0.5, 1.0, rr);
    vec3 tint = bulbColor(fract(dr.id * 7.3));
    col *= 1.0 - 0.55 * edge * dr.mask;
    col = mix(col, col * tint * 1.9 + tint * 0.03, dr.orn * dr.mask * 0.6);
    col += tint * edge * edge * dr.orn * dr.mask * (0.35 + 0.4 * au);
    float hl = sst(0.34, 0.0, length(dr.v - vec2(-0.33, 0.42)));
    col += vec3(1.0, 0.86, 0.62) * hl * hl * dr.mask * (0.55 + 0.9 * dr.orn) * (1.0 + 0.6 * au);
    col += mix(vec3(1.0, 0.8, 0.6), tint, dr.orn) * sst(0.3, 0.0, length(dr.v - vec2(0.28, -0.5))) * 0.3 * dr.mask;

    // frame, wreath / garland, string lights
    if (porthole) portholeFrame(s, t, px, col); else ceilingFrame(s, t, px, col);
    drawBulbs(s, porthole, t, au, px, col);

    // grain, exposure, filmic tonemap
    col += (hash21(fragCoord + fract(t * 7.13) * 400.0) - 0.5) * 0.012;
    col = max(col, 0.0) * 0.95 * uBright;
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
    if (porthole) col *= sst(1.0 + px, 1.0 - px, length(s));
    return col;
}
