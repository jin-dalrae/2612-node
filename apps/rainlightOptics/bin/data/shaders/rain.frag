#version 150

uniform vec2 uSize;
uniform int uSide;
uniform vec4 uDrop;
uniform vec4 uSweep;
uniform vec3 uWiper;
in vec2 vUv;
out vec4 fragColor;

float hash(vec2 cell) {
    return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
}

vec3 drop(vec2 pixel, vec2 center, vec2 radii) {
    vec2 offset = (pixel - center) / radii;
    float radius = length(offset);
    return vec3(offset, 1.0 - smoothstep(0.73, 1.04, radius));
}

vec2 wiper(vec2 pixel) {
    if (uSide == 0 || uWiper.x < 0.0 || uWiper.x > 2.0 * uWiper.y + uWiper.z) {
        return vec2(0.0);
    }
    vec2 offset = pixel - uSize * vec2(0.49, 1.04);
    float progress = (atan(offset.y, offset.x) - uSweep.x) / (uSweep.y - uSweep.x);
    if (progress < 0.0 || progress > 1.0) {
        return vec2(0.0);
    }
    float firstPass = progress * uWiper.y;
    float returnPass = (2.0 - progress) * uWiper.y;
    if (uWiper.x < firstPass) {
        return vec2(0.0);
    }
    float lastPass = uWiper.x >= returnPass ? returnPass : firstPass;
    float moistureRecovery = 1.0 - smoothstep(1.0, uWiper.z, uWiper.x - lastPass);
    float radius = length(offset) / uSize.y;
    float wiped = smoothstep(uSweep.z, uSweep.z + 0.017, radius)
                 * (1.0 - smoothstep(uSweep.w - 0.010, uSweep.w, radius));
    float bead = exp(-abs(radius - uSweep.w) * 330.0);
    return vec2(wiped, bead) * moistureRecovery;
}

void main() {
    vec2 pixel = vUv * uSize;
    vec2 cell = floor(pixel / 27.0);
    float seed = hash(cell + vec2(17.0, 4.0));
    vec2 center = (cell + 0.28 + 0.44 * vec2(hash(cell), hash(cell + 15.0))) * 27.0;
    float radius = 1.2 + 3.3 * seed;
    vec3 water = drop(pixel, center, vec2(radius, radius * (uSide == 1 ? 1.23 : 0.83)));
    water.z *= step(0.78, seed);
    if (uSide == 1 && length(pixel - uDrop.xy) < 24.0) {
        water = drop(pixel, uDrop.xy, uDrop.zw);
    }

    float localX = pixel.x - uSize.x * 0.50;
    float centerY = uSize.y * (uSide == 1 ? 0.35 : 0.41) + 0.15 * localX + 9.0 * sin(localX * 0.009);
    float slope = 0.15 + 0.081 * cos(localX * 0.009);
    vec2 normal = normalize(vec2(-slope, 1.0));
    float signedDistance = (pixel.y - centerY) * normal.y;
    float halfWidth = 13.0;
    float streak = (1.0 - smoothstep(halfWidth * 0.73, halfWidth, abs(signedDistance)))
                 * (1.0 - smoothstep(0.10, 0.25, abs(vUv.x - 0.51)));
    if (uSide == 1) {
        streak *= smoothstep(0.038, 0.065, abs(vUv.x - 0.60));
    }

    vec2 swept = wiper(pixel);
    water.z *= 1.0 - 0.96 * swept.x;
    streak *= 1.0 - 0.96 * swept.x;
    if (streak > water.z) {
        fragColor = vec4(normal * signedDistance / halfWidth, streak, 1.0);
    } else if (swept.y * 0.36 > water.z) {
        vec2 radiusVector = pixel - uSize * vec2(0.49, 1.04);
        vec2 tangent = normalize(vec2(-radiusVector.y, radiusVector.x));
        fragColor = vec4(tangent, swept.y * 0.36, -1.0);
    } else {
        fragColor = vec4(water.xy, water.z, 0.0);
    }
}
