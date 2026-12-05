#version 150

uniform vec2 uSize;
uniform float uTime;
uniform int uSide;
uniform float uDepthWarp;
in vec2 vUv;
out vec4 fragColor;

float hash(float p) {
    return fract(sin(p * 19.37) * 49745.31);
}

float apparentScale(float depth) {
    return 1.0 / (1.0 - 0.70 * depth * uDepthWarp);
}

vec3 lightAt(vec2 uv, vec2 point, vec3 color, float size) {
    vec2 offset = (uv - point) * vec2(uSize.x / uSize.y, 1.0);
    float distanceSquared = dot(offset, offset) / (size * size);
    return color * (0.88 * exp(-2.8 * distanceSquared) + 0.22 * exp(-0.27 * distanceSquared));
}

vec3 ceilingLayer(vec3 background, vec2 uv, float depth, float speed, float seed) {
    float scale = apparentScale(depth);
    float count = 11.0 / scale;
    float lane = (uv.x + uTime * speed) * count + uv.y * 0.48;
    float cell = floor(lane);
    float variation = hash(cell + seed);
    float curl = hash(cell + seed * 3.17);
    float length = scale * (0.152 + 0.044 * variation);
    float reach = uv.y / length;
    float lean = 0.50 * (0.2 + 0.8 * curl);
    float spine = mix(0.29, 0.44, variation) + lean * reach - 0.12 * reach * reach;
    float x = fract(lane) - spine;
    float taper = 1.0 - smoothstep(0.38, 1.0, reach);
    float forks = (12.0 + 62.0 * abs(x)) * reach + (18.0 + 7.0 * curl) * abs(x);
    float needles = sin((61.0 + 22.0 * variation) * reach + forks + 7.0 * curl);
    float width = taper * (0.032 + (0.12 + 0.12 * curl) * smoothstep(-0.62, 0.79, needles));
    float foliage = (1.0 - smoothstep(width - 0.015, width + 0.012, abs(x))) * taper;

    vec3 green = mix(vec3(0.015, 0.10, 0.092), vec3(0.11, 0.51, 0.31),
                     smoothstep(0.0, 1.0, 0.47 + 0.39 * needles + 0.61 * x));
    float stem = (1.0 - smoothstep(0.007, 0.032, abs(x))) * (1.0 - smoothstep(0.83, 1.0, reach));
    vec3 branches = mix(background, green, max(foliage, stem * 0.63));

    float bulbReach = mix(0.72, 0.94, hash(cell + 43.0 + seed));
    float bulbY = length * bulbReach;
    float bulbSpine = mix(0.29, 0.44, variation) + lean * bulbReach - 0.12 * bulbReach * bulbReach;
    float bulbX = (cell + bulbSpine - bulbY * 0.48) / count - uTime * speed;
    vec3 bulb = lightAt(uv, vec2(bulbX, bulbY), vec3(1.22, 0.75, 0.29),
                       0.0040 + 0.0022 * variation);
    return branches + bulb * mix(0.7, 1.0, step(0.34, variation));
}

vec3 ceiling(vec2 uv) {
    float air = exp(-6.8 * pow(uv.y - 0.49, 2.0));
    float cloudShape = sin(12.0 * uv.x + 10.0 * uv.y + uTime * 0.12 + sin(14.0 * uv.x - 4.0 * uv.y));
    float clouds = 0.052 * smoothstep(0.15, 0.99, cloudShape);
    vec3 color = mix(vec3(0.07, 0.21, 0.43), vec3(0.24, 0.58, 0.82), air) + clouds;
    vec2 oppositeEdge = vec2(uv.x, 1.0 - uv.y);
    color = ceilingLayer(color, uv, 0.89, 0.049, 11.0);
    color = ceilingLayer(color, oppositeEdge, 0.79, 0.055, 113.0);
    color = ceilingLayer(color, uv, 0.14, 0.184, 53.0);
    return ceilingLayer(color, oppositeEdge, 0.09, 0.197, 69.0);
}

vec3 cityLayer(vec3 background, vec2 uv, float depth, float speed, float ground, float seed) {
    float scale = apparentScale(depth);
    float lane = (uv.x + uTime * speed) * (23.0 / scale) + seed;
    float id = floor(lane);
    float height = (0.084 + 0.104 * hash(id + 12.4)) * scale;
    float top = ground - height;
    float localX = abs(fract(lane) - 0.5);
    float across = 0.26 + 0.18 * hash(id + 9.2);
    float roof = top + 0.010 * scale * smoothstep(across * 0.62, across * 0.91, localX);
    float body = smoothstep(roof, roof + 0.002, uv.y) * step(uv.y, ground + 0.02);
    body *= 1.0 - smoothstep(across, across + 0.01, localX);
    vec3 wall = mix(vec3(0.035, 0.062, 0.081), vec3(0.12, 0.21, 0.29), depth);
    vec3 color = mix(background, wall + vec3(0.01 * hash(id)), body);
    vec2 room = vec2(lane * 3.0, uv.y * (55.0 / sqrt(scale)));
    vec2 windowOffset = fract(room) - 0.5;
    float windows = step(0.52, hash(floor(room.x) + 91.7 * floor(room.y)));
    windows *= step(abs(windowOffset.x), 0.18) * step(abs(windowOffset.y), 0.20) * body;
    return color + windows * mix(vec3(0.47, 0.30, 0.14), vec3(0.24, 0.21, 0.16), depth);
}

vec3 sideWindow(vec2 uv) {
    vec3 color = mix(vec3(0.05, 0.13, 0.25), vec3(0.33, 0.47, 0.59), smoothstep(0.0, 0.56, uv.y));
    float hill = 0.43 + 0.023 * sin((uv.x + uTime * 0.011) * 8.0) + 0.018 * sin(uv.x * 22.0);
    color = mix(color, vec3(0.10, 0.20, 0.27), smoothstep(hill, hill + 0.008, uv.y));
    color = cityLayer(color, uv, 0.88, 0.022, 0.67, 13.0);
    color = cityLayer(color, uv, 0.10, 0.107, 0.75, 67.0);
    color = mix(color, vec3(0.045, 0.083, 0.11), smoothstep(0.65, 0.76, uv.y));

    float post = uv.x * 8.0 + uTime * 0.95;
    float postId = floor(post + 0.5);
    float postX = (postId - uTime * 0.95) / 8.0;
    float lampY = 0.30 + 0.20 * hash(postId + 5.2);
    float pole = (1.0 - smoothstep(0.006, 0.021, abs(post - postId)));
    color = mix(color, vec3(0.039, 0.073, 0.092),
                pole * smoothstep(lampY, lampY + 0.005, uv.y) * (1.0 - smoothstep(0.66, 0.86, uv.y)));
    color += lightAt(uv, vec2(postX, lampY), vec3(1.10, 0.70, 0.33), 0.010);
    return color;
}

void main() {
    vec3 color = uSide == 1 ? sideWindow(vUv) : ceiling(vUv);
    float grain = (hash(dot(gl_FragCoord.xy, vec2(0.419, 0.738))) - 0.5) * 0.018;
    fragColor = vec4(color + grain, 1.0);
}
