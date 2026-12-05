import fragmentSource from './studies/golden-gate.frag?raw';
import { SurfaceId, surfaces } from './shared';

export const styles = ['Contour ribbons', 'Ink wash (sumuk)', 'Blue hour', 'Constellation', 'Bojagi patchwork'];

const vertexSource = `#version 300 es
layout(location = 0) in vec2 aCorner;
void main() { gl_Position = vec4(aCorner * 2.0 - 1.0, 0.0, 1.0); }
`;

const params = new URLSearchParams(location.search);
const surface = surfaces[(params.get('surface') ?? 'ceiling') as SurfaceId] ?? surfaces.ceiling;
const style = Number(params.get('style') ?? 0);
const frozen = params.get('t');
document.title = `Golden Gate | ${styles[style] ?? style} | ${surface.label}`;

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
canvas.width = surface.width;
canvas.height = surface.height;
const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true })!;

function compile(type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? 'compile failed');
  }
  return shader;
}

try {
  const program = gl.createProgram()!;
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  gl.uniform2f(at('uSize'), surface.width, surface.height);
  gl.uniform1i(at('uStyle'), style);
  gl.uniform1f(at('uWarp'), Number(params.get('warp') ?? surface.warp));
  const start = performance.now();
  const frame = () => {
    gl.uniform1f(at('uTime'), frozen === null ? (performance.now() - start) / 1000 : Number(frozen));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (frozen === null) requestAnimationFrame(frame);
    else document.body.dataset.ready = '1';
  };
  frame();
} catch (error) {
  const message = document.querySelector<HTMLDivElement>('#error')!;
  message.hidden = false;
  message.textContent = String(error instanceof Error ? error.message : error);
}

window.addEventListener('keydown', (event) => {
  const n = Number(event.key);
  if (n >= 1 && n <= styles.length) {
    params.set('style', String(n - 1));
    location.search = params.toString();
  } else if (event.key.toLowerCase() === 'f') {
    void document.documentElement.requestFullscreen();
  }
});
