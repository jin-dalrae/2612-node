#version 150

uniform mat4 modelViewProjectionMatrix;
uniform int uIntoBuffer;
in vec4 position;
in vec2 texcoord;
out vec2 vUv;

void main() {
    vUv = texcoord;
    if (uIntoBuffer == 1) {
        gl_Position = vec4(vUv.x * 2.0 - 1.0, 1.0 - vUv.y * 2.0, 0.0, 1.0);
    } else {
        gl_Position = modelViewProjectionMatrix * position;
    }
}
