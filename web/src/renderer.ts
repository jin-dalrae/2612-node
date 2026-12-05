import worldSource from '../../apps/rainlightOptics/bin/data/shaders/world.frag?raw';
import rainSource from '../../apps/rainlightOptics/bin/data/shaders/rain.frag?raw';
import glassSource from '../../apps/rainlightOptics/bin/data/shaders/glass.frag?raw';
import { Surface, sweepSeconds, wetnessRecoverySeconds } from './shared';

// The oF shaders are GLSL 150. pow() of a negative base is undefined in GLSL ES, and they square signed values.
const esHeader = `#version 300 es
precision highp float;
precision highp int;
float safePow(float a, float b) { return b == 2.0 ? a * a : pow(max(a, 0.0), b); }
#define pow safePow
`;

const vertexSource = `#version 300 es
layout(location = 0) in vec2 aCorner;
out vec2 vUv;
void main() {
    vUv = aCorner;
    gl_Position = vec4(aCorner.x * 2.0 - 1.0, 1.0 - aCorner.y * 2.0, 0.0, 1.0);
}
`;

// Barrel warp for the circular LEDs: magnifies the center and compresses toward the rim.
const presentSource = `#version 300 es
precision highp float;
uniform sampler2D uImage;
uniform float uWarp;
in vec2 vUv;
out vec4 fragColor;
void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    vec2 q = p * (1.0 + uWarp * r * r) / (1.0 + uWarp);
    vec2 uv = q * 0.5 + 0.5;
    vec3 color = texture(uImage, vec2(uv.x, 1.0 - uv.y)).rgb;
    color *= 1.0 - uWarp * 0.9 * smoothstep(0.55, 1.05, r);
    fragColor = vec4(color, 1.0);
}
`;

const sweep = [-2.76, -0.38, 0.16, 0.87] as const;

type Uniforms = Record<string, WebGLUniformLocation | null>;

interface Program {
  program: WebGLProgram;
  uniforms: Uniforms;
}

interface Target {
  framebuffer: WebGLFramebuffer;
  texture: WebGLTexture;
}

export interface FrameParams {
  time: number;
  gong: number;
  wiperElapsed: number;
  glass: boolean;
}

export class Renderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly world: Program;
  private readonly rain: Program;
  private readonly glass: Program;
  private readonly present: Program;
  private readonly scene: Target;
  private readonly water: Target;
  private readonly composite: Target;
  private readonly drop: [number, number, number, number];

  constructor(private readonly canvas: HTMLCanvasElement, private readonly surface: Surface) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) {
      throw new Error('WebGL2 is not available in this browser.');
    }
    if (!gl.getExtension('EXT_color_buffer_float')) {
      throw new Error('EXT_color_buffer_float is required for the rain buffer.');
    }
    this.gl = gl;
    canvas.width = surface.width;
    canvas.height = surface.height;

    this.world = this.link(port(worldSource), ['uSize', 'uTime', 'uSide', 'uDepthWarp']);
    this.rain = this.link(port(rainSource), ['uSize', 'uSide', 'uDrop', 'uSweep', 'uWiper']);
    this.glass = this.link(port(glassSource), ['uScene', 'uRain', 'uSize', 'uDrop', 'uGong', 'uMode']);
    this.present = this.link(presentSource, ['uImage', 'uWarp']);

    this.scene = this.target(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    this.water = this.target(gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT);
    this.composite = this.target(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    this.drop = [surface.width * 0.6, surface.height * 0.35, 7.0, 8.5];

    const corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.BLEND);
  }

  render({ time, gong, wiperElapsed, glass }: FrameParams): void {
    const { gl, surface } = this;
    const { width, height } = surface;
    const side = surface.side ? 1 : 0;
    gl.viewport(0, 0, width, height);

    this.use(this.world, this.scene.framebuffer);
    gl.uniform2f(this.world.uniforms.uSize, width, height);
    gl.uniform1f(this.world.uniforms.uTime, time);
    gl.uniform1i(this.world.uniforms.uSide, side);
    gl.uniform1f(this.world.uniforms.uDepthWarp, 1);
    this.draw();

    if (glass) {
      this.use(this.rain, this.water.framebuffer);
      gl.uniform2f(this.rain.uniforms.uSize, width, height);
      gl.uniform1i(this.rain.uniforms.uSide, side);
      gl.uniform4f(this.rain.uniforms.uDrop, ...this.drop);
      gl.uniform4f(this.rain.uniforms.uSweep, ...sweep);
      gl.uniform3f(this.rain.uniforms.uWiper, wiperElapsed, sweepSeconds, wetnessRecoverySeconds);
      this.draw();
    }

    this.use(this.glass, this.composite.framebuffer);
    this.bind(0, this.scene.texture, this.glass.uniforms.uScene);
    this.bind(1, this.water.texture, this.glass.uniforms.uRain);
    gl.uniform2f(this.glass.uniforms.uSize, width, height);
    gl.uniform4f(this.glass.uniforms.uDrop, ...this.drop);
    gl.uniform1f(this.glass.uniforms.uGong, gong);
    gl.uniform1i(this.glass.uniforms.uMode, glass ? 1 : 0);
    this.draw();

    this.use(this.present, null);
    this.bind(0, this.composite.texture, this.present.uniforms.uImage);
    gl.uniform1f(this.present.uniforms.uWarp, surface.warp);
    this.draw();
  }

  private use(program: Program, framebuffer: WebGLFramebuffer | null): void {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, framebuffer);
    this.gl.useProgram(program.program);
  }

  private bind(unit: number, texture: WebGLTexture, location: WebGLUniformLocation | null): void {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(location, unit);
  }

  private draw(): void {
    this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
  }

  private target(internalFormat: number, format: number, type: number): Target {
    const { gl } = this;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, this.surface.width, this.surface.height, 0, format, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('Framebuffer is incomplete.');
    }
    return { framebuffer, texture };
  }

  private link(fragmentSource: string, names: string[]): Program {
    const { gl } = this;
    const program = gl.createProgram()!;
    gl.attachShader(program, this.compile(gl.VERTEX_SHADER, vertexSource));
    gl.attachShader(program, this.compile(gl.FRAGMENT_SHADER, fragmentSource));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? 'Shader link failed.');
    }
    const uniforms: Uniforms = {};
    for (const name of names) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }
    return { program, uniforms };
  }

  private compile(type: number, source: string): WebGLShader {
    const { gl } = this;
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader compile failed.');
    }
    return shader;
  }
}

function port(source: string): string {
  return source.replace(/^\s*#version 150\s*/, esHeader);
}
