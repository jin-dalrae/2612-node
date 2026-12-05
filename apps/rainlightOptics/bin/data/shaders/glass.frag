#version 150

uniform sampler2D uScene;
uniform sampler2D uRain;
uniform vec2 uSize;
uniform vec4 uDrop;
uniform float uGong;
uniform int uMode;
in vec2 vUv;
out vec4 fragColor;

vec2 textureUv(vec2 uv) {
    return vec2(uv.x, 1.0 - uv.y);
}

vec3 sceneAt(vec2 pixel) {
    return texture(uScene, textureUv(pixel / uSize)).rgb;
}

vec3 dispersed(vec2 point, vec2 offset) {
    return vec3(sceneAt(point + offset).r, sceneAt(point).g, sceneAt(point - offset).b);
}

vec3 magnified() {
    vec2 q = (vUv - 0.5) * 2.28;
    float radius = length(q / vec2(0.89, 1.0));
    if (radius >= 1.0) {
        return vec3(0.023, 0.044, 0.070);
    }

    // Screen-space proxy for direct transmission through a converging lens.
    // The diagnostic ray diagram is calculated separately on the CPU.
    vec2 projected = uDrop.xy - q * vec2(180.0, 119.0) * (0.72 + 0.28 * radius * radius);
    vec3 miniature = dispersed(projected, q * (4.0 + 13.0 * radius * radius));
    float rim = exp(-pow((radius - 0.93) * 28.0, 2.0));
    float highlight = pow(max(0.0, dot(normalize(q + vec2(0.0001)), vec2(-0.6, -0.8))), 5.0);
    vec3 lens = miniature * (1.0 - 0.32 * rim) + rim * (vec3(0.08, 0.23, 0.29) + 0.32 * highlight);
    float wetness = texture(uRain, textureUv(uDrop.xy / uSize)).b;
    vec3 cleared = sceneAt(uDrop.xy + q * 55.0);
    return mix(cleared, lens, wetness);
}

void main() {
    if (uMode == 2) {
        fragColor = vec4(magnified(), 1.0);
        return;
    }
    vec2 pixel = vUv * uSize;
    vec3 base = sceneAt(pixel);
    if (uMode == 0) {
        fragColor = vec4(base, 1.0);
        return;
    }

    vec4 water = texture(uRain, textureUv(vUv));
    if (water.b <= 0.0) {
        fragColor = vec4(base, 1.0);
        return;
    }

    if (water.a < 0.0) {
        vec2 smear = water.rg * 7.0;
        vec3 spread = 0.5 * (sceneAt(pixel + smear) + sceneAt(pixel - smear));
        fragColor = vec4(mix(base, spread, water.b), 1.0);
        return;
    }

    float streak = step(0.5, water.a);
    vec2 bend = -water.rg * mix(8.5, 10.0, streak);
    vec2 normalSample = pixel + bend;
    vec2 reflectedSample = pixel - water.rg * 26.0;
    float flip = streak * uGong;
    vec2 samplePoint = mix(normalSample, reflectedSample, flip);
    vec3 through = dispersed(samplePoint, water.rg * (1.4 + 12.0 * flip));
    float lit = smoothstep(0.48, 0.93, max(through.r, max(through.g, through.b)));
    through += lit * pow(min(1.0, length(water.rg)), 3.0) * vec3(0.055, 0.12, 0.17);
    fragColor = vec4(mix(base, through, water.b), 1.0);
}
