#!/usr/bin/env python3
"""Offline renderer for the Santa Train shader (headless OpenGL via moderngl/EGL).

  python3 render.py still --mode porthole --time 12 --out frame.png
  python3 render.py video --mode ceiling --seconds 60 --fps 30 --out ceiling.mp4
"""
import argparse, pathlib, subprocess, sys
import moderngl
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[1]
CORE = (ROOT / "shaders" / "santa_train.glsl").read_text()
SIZES = {"porthole": (1920, 1904), "ceiling": (3840, 1600)}

FRAG = """#version 330
uniform float iTime; uniform vec2 iResolution; uniform float uMode, uTravel, uRain, uAudio, uBright;
out vec4 fragColor;
%s
void main(){ fragColor = vec4(render(gl_FragCoord.xy), 1.0); }
"""
VERT = """#version 330
in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }
"""


class Renderer:
    def __init__(self, w, h, ss=1):
        self.w, self.h = w, h
        self.ctx = moderngl.create_standalone_context(**({"backend": "egl"} if sys.platform.startswith("linux") else {}))
        self.prog = self.ctx.program(vertex_shader=VERT, fragment_shader=FRAG % CORE)
        vbo = self.ctx.buffer(np.array([-1, -1, 1, -1, -1, 1, 1, 1], dtype="f4"))
        self.vao = self.ctx.simple_vertex_array(self.prog, vbo, "p")
        self.fbo = self.ctx.simple_framebuffer((w, h))

    def frame(self, **u):
        self.fbo.use()
        for k, v in u.items():
            if k in self.prog:
                self.prog[k].value = v
        self.prog["iResolution"].value = (self.w, self.h)
        self.vao.render(moderngl.TRIANGLE_STRIP)
        data = self.fbo.read(components=3)
        return np.frombuffer(data, np.uint8).reshape(self.h, self.w, 3)[::-1]


def uniforms(mode, t, speed, rain, audio, bright):
    return dict(iTime=t, uMode=0.0 if mode == "porthole" else 1.0, uTravel=t * speed,
                uRain=rain, uAudio=audio, uBright=bright)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("kind", choices=["still", "video"])
    ap.add_argument("--mode", choices=list(SIZES), default="porthole")
    ap.add_argument("--time", type=float, default=10.0)
    ap.add_argument("--seconds", type=float, default=60.0)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--scale", type=float, default=1.0, help="resolution scale (0.5 = half size)")
    ap.add_argument("--speed", type=float, default=0.18)
    ap.add_argument("--rain", type=float, default=0.7)
    ap.add_argument("--audio", type=float, default=0.0)
    ap.add_argument("--bright", type=float, default=1.0)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    w, h = (max(2, 2 * round(d * a.scale / 2)) for d in SIZES[a.mode])  # even sizes for yuv420p
    r = Renderer(w, h)
    if a.kind == "still":
        from PIL import Image
        Image.fromarray(r.frame(**uniforms(a.mode, a.time, a.speed, a.rain, a.audio, a.bright))).save(a.out)
        return
    n = int(a.seconds * a.fps)
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                           "-s", f"{w}x{h}", "-r", str(a.fps), "-i", "-", "-c:v", "libx264", "-preset", "slow",
                           "-crf", "16", "-pix_fmt", "yuv420p", a.out], stdin=subprocess.PIPE)
    for i in range(n):
        t = a.time + i / a.fps
        ff.stdin.write(r.frame(**uniforms(a.mode, t, a.speed, a.rain, a.audio, a.bright)).tobytes())
        if i % a.fps == 0:
            print(f"{i}/{n}", file=sys.stderr, flush=True)
    ff.stdin.close()
    ff.wait()


if __name__ == "__main__":
    main()
