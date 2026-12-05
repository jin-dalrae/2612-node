#version 300 es
precision highp float;

// Golden Gate Bridge style studies. uStyle: 0 contours, 1 ink wash, 2 blue hour, 3 constellation, 4 bojagi.
uniform vec2 uSize;
uniform float uTime;
uniform int uStyle;
uniform float uWarp;
out vec4 fragColor;

const vec3 orange = vec3(0.75, 0.21, 0.17);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}

float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
    return v;
}

float box(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }

// Bridge space: towers at x = +-0.5, anchorages at +-1.25, water y = 0, deck y = 0.22, tower tops y = 0.75.
float cableY(float x) {
    float ax = abs(x);
    if (ax < 0.5) return 0.25 + 0.5 * (ax / 0.5) * (ax / 0.5);
    float t = clamp((ax - 0.5) / 0.75, 0.0, 1.0);
    return mix(0.75, 0.24, t) - 0.06 * t * (1.0 - t);
}

float x2slope(float x) {
    return (cableY(x + 0.001) - cableY(x - 0.001)) / 0.002;
}

float tower(vec2 q, float x0) {
    float d = 1e3;
    for (int s = -1; s <= 1; s += 2) {
        float legX = x0 + float(s) * 0.022;
        float halfW = 0.012 - 0.003 * step(0.45, q.y) - 0.002 * step(0.62, q.y);
        d = min(d, max(abs(q.x - legX) - halfW, max(-q.y - 0.02, q.y - 0.75)));
    }
    for (int i = 0; i < 4; i++) {
        float h = 0.31 + 0.145 * float(i);
        d = min(d, box(q, vec2(x0, h), vec2(0.032, 0.007)));
    }
    return min(d, box(q, vec2(x0, 0.0), vec2(0.05, 0.03)));
}

float bridge(vec2 q) {
    float d = min(tower(q, -0.5), tower(q, 0.5));
    d = min(d, box(q, vec2(0.0, 0.215), vec2(1.32, 0.011)));
    float yc = cableY(q.x);
    float slope = abs(x2slope(q.x));
    if (abs(q.x) < 1.25) {
        d = min(d, abs(q.y - yc) / sqrt(1.0 + slope * slope) - 0.0035);
        float sx = abs(fract(q.x / 0.025 + 0.5) - 0.5) * 0.025;
        d = min(d, max(sx - 0.0009, max(0.22 - q.y, q.y - yc)));
    }
    d = min(d, box(q, vec2(-1.27, 0.2), vec2(0.04, 0.05)));
    return min(d, box(q, vec2(1.27, 0.2), vec2(0.04, 0.05)));
}

float hills(float x, float seed, float height) {
    return height * (0.55 + 0.45 * fbm(vec2(x * 1.3 + seed, seed)));
}

vec3 contours(vec2 q, float d, float px) {
    vec3 color = vec3(0.01, 0.012, 0.02);
    for (int i = 0; i < 3; i++) {
        float k = float(i);
        float wave = d * (38.0 + 14.0 * k) - uTime * (0.6 + 0.25 * k);
        float line = abs(fract(wave) - 0.5) / (38.0 + 14.0 * k);
        float ink = 1.0 - smoothstep(0.0, px * 1.4, line);
        vec3 hue = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + 0.12 * k + d * 1.5 + uTime * 0.03));
        color += ink * hue * exp(-max(d, 0.0) * (5.0 + 3.0 * k)) * 0.9;
    }
    color += vec3(1.0, 0.45, 0.32) * (1.0 - smoothstep(0.0, px * 2.0, d));
    return color;
}

vec3 inkWash(vec2 q, vec2 uv, float d, float px) {
    vec3 paper = vec3(0.93, 0.9, 0.82) * (0.94 + 0.06 * fbm(uv * vec2(260.0, 300.0)));
    float ink = 0.0;
    for (int i = 0; i < 3; i++) {
        float k = float(i);
        float ridge = hills(q.x * (0.7 + 0.4 * k), 3.0 + 9.0 * k, 0.55 - 0.13 * k) - 0.05;
        float layer = (1.0 - smoothstep(ridge - 0.04, ridge + 0.01, q.y)) * (0.18 + 0.12 * k);
        ink = max(ink, layer * (0.6 + 0.4 * fbm(q * 6.0 + k)));
    }
    float fog = smoothstep(0.08, 0.5, fbm(vec2(q.x * 1.4 - uTime * 0.03, q.y * 3.0)) + 0.35 - q.y * 0.4);
    float structure = 1.0 - smoothstep(-px, px * 2.5, d + 0.002 * (fbm(q * 90.0) - 0.5));
    ink = max(ink, structure * mix(0.95, 0.35, fog * smoothstep(0.2, 0.75, q.y)));
    float water = step(q.y, 0.0) * 0.08 * smoothstep(0.4, 0.6, fbm(vec2(q.x * 3.0 + uTime * 0.05, q.y * 40.0)));
    ink = max(ink, water);
    return mix(paper, vec3(0.08, 0.08, 0.1), ink);
}

vec3 blueHour(vec2 q, vec2 uv, float d, float px) {
    vec2 r = q;
    bool below = q.y < 0.0;
    if (below) r.y = -q.y + 0.01 * sin(q.x * 90.0 + uTime * 2.0) * (1.0 - smoothstep(-0.3, 0.0, q.y));
    vec3 sky = mix(vec3(0.95, 0.52, 0.36), vec3(0.08, 0.14, 0.32), smoothstep(0.0, 0.9, r.y));
    sky = mix(sky, vec3(0.02, 0.04, 0.12), smoothstep(0.7, 1.4, r.y));
    float ridge = hills(r.x, 4.0, 0.22);
    vec3 color = mix(sky, vec3(0.06, 0.07, 0.13), (1.0 - smoothstep(ridge - 0.003, ridge + 0.003, r.y)));
    float city = step(abs(r.x + 0.9) - 0.35, 0.0) * step(r.y, 0.03 + 0.08 * hash(vec2(floor(r.x * 60.0), 1.0)));
    color += city * 0.25 * vec3(1.0, 0.75, 0.45) * step(0.7, hash(floor(r * 300.0)));
    float rd = bridge(r);
    float body = 1.0 - smoothstep(-px, px, rd);
    vec3 bridgeColor = orange * (0.45 + 0.4 * smoothstep(0.0, 0.8, r.y));
    color = mix(color, bridgeColor, body);
    float deckLights = step(abs(r.y - 0.229), 0.004) * step(0.5, fract(r.x * 70.0)) * step(abs(r.x), 1.3);
    color += deckLights * vec3(1.0, 0.82, 0.5) * 1.4;
    for (int s = -1; s <= 1; s += 2) {
        vec2 beacon = vec2(0.5 * float(s), 0.765);
        float blink = 0.5 + 0.5 * sin(uTime * 3.0 + float(s));
        color += vec3(1.0, 0.15, 0.1) * blink * 0.004 / (length((r - beacon) * vec2(1.0, 1.0)) + 0.004);
    }
    float fog = smoothstep(0.35, 0.8, fbm(vec2(r.x * 1.2 - uTime * 0.04, r.y * 4.0))) * smoothstep(0.05, 0.3, r.y) * (1.0 - smoothstep(0.4, 0.9, r.y));
    color = mix(color, vec3(0.75, 0.72, 0.8), fog * 0.55);
    if (below) color *= vec3(0.45, 0.55, 0.7);
    float drops = step(0.985, hash(floor(uv * vec2(uSize.x / 18.0, uSize.y / 18.0))));
    return color + drops * 0.05;
}

vec3 constellation(vec2 q, float px) {
    vec3 color = mix(vec3(0.0, 0.01, 0.04), vec3(0.02, 0.03, 0.09), q.y);
    float cell = 0.011;
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 id = floor(q / cell) + vec2(i, j);
            vec2 point = (id + 0.25 + 0.5 * vec2(hash(id), hash(id + 7.0))) * cell;
            float onBridge = 1.0 - smoothstep(0.0, 0.006, bridge(point));
            float star = step(0.992, hash(id + 31.0)) * 0.5;
            float glow = max(onBridge, star);
            if (glow <= 0.0) continue;
            float twinkle = 0.6 + 0.4 * sin(uTime * (1.0 + 3.0 * hash(id + 3.0)) + 6.28 * hash(id));
            float r = length(q - point);
            vec3 tint = mix(vec3(0.55, 0.75, 1.0), vec3(1.0, 0.55, 0.35), onBridge * step(0.4, hash(id + 11.0)));
            color += tint * glow * twinkle * (0.0016 / (r + 0.0010)) * 1.4;
        }
    }
    return color;
}

vec3 bojagi(vec2 q, vec2 uv, float d, float px) {
    vec2 p = uv * vec2(uSize.x / uSize.y, 1.0) * 3.0;
    vec2 cell = floor(p);
    vec2 local = fract(p);
    float split = hash(cell);
    vec2 sub = split > 0.5 ? vec2(step(0.3 + 0.4 * hash(cell + 1.0), local.x), 0.0) : vec2(0.0, step(0.3 + 0.4 * hash(cell + 2.0), local.y));
    vec2 id = cell * 2.0 + sub;
    vec3 palette[5] = vec3[](vec3(0.86, 0.36, 0.33), vec3(0.95, 0.78, 0.45), vec3(0.42, 0.62, 0.7), vec3(0.88, 0.85, 0.76), vec3(0.55, 0.7, 0.52));
    vec3 color = palette[int(hash(id) * 5.0)] * (0.85 + 0.15 * sin(uTime * 0.4 + hash(id) * 6.28));
    color *= 0.92 + 0.08 * noise(uv * vec2(900.0, 40.0));
    vec2 edge = min(local, 1.0 - local);
    float seam = 1.0 - smoothstep(0.0, 0.025, min(edge.x, edge.y));
    float inner = split > 0.5 ? abs(local.x - (0.3 + 0.4 * hash(cell + 1.0))) : abs(local.y - (0.3 + 0.4 * hash(cell + 2.0)));
    seam = max(seam, 1.0 - smoothstep(0.0, 0.02, inner));
    color = mix(color, color * 0.55, seam);
    float body = 1.0 - smoothstep(-px, px, d - 0.004);
    float stitch = step(0.5, fract((q.x + q.y) * 140.0));
    color = mix(color, mix(vec3(0.2, 0.12, 0.2), vec3(0.98, 0.95, 0.9), stitch * 0.0) , body * 0.85);
    return color;
}

void main() {
    vec2 uv = gl_FragCoord.xy / uSize;
    vec2 c = uv * 2.0 - 1.0;
    float r = length(c);
    c *= (1.0 + uWarp * r * r) / (1.0 + uWarp);
    uv = c * 0.5 + 0.5;
    float aspect = uSize.x / uSize.y;
    float halfWidth = aspect * 0.5;
    float scale = min(1.38 / halfWidth, 1.25);
    vec2 q = vec2((uv.x - 0.5) * aspect, uv.y - 0.2) * scale;
    float px = scale / uSize.y;
    float d = bridge(q);
    vec3 color;
    if (uStyle == 0) color = contours(q, d, px);
    else if (uStyle == 1) color = inkWash(q, uv, d, px);
    else if (uStyle == 2) color = blueHour(q, uv, d, px);
    else if (uStyle == 3) color = constellation(q, px);
    else color = bojagi(q, uv, d, px);
    color *= 1.0 - uWarp * 0.9 * smoothstep(0.55, 1.05, r);
    fragColor = vec4(color, 1.0);
}
