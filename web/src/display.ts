import { Renderer } from './renderer';
import { gongEnvelope, loadState, publish, showTime, subscribe, SurfaceId, surfaces, triggerGong, triggerWiper } from './shared';

const params = new URLSearchParams(location.search);
const surface = surfaces[(params.get('surface') ?? 'ceiling') as SurfaceId] ?? surfaces.ceiling;
const warp = params.get('warp');
const config = warp === null ? surface : { ...surface, warp: Number(warp) };
document.title = `Rainlight Express | ${surface.label}`;

let state = loadState();
subscribe((next) => (state = next));

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
try {
  const renderer = new Renderer(canvas, config);
  const frame = () => {
    const now = Date.now();
    renderer.render({
      time: showTime(state, now),
      gong: gongEnvelope(state, now),
      wiperElapsed: (now - state.wiperAt) / 1000,
      glass: state.glass,
    });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
} catch (error) {
  const message = document.querySelector<HTMLDivElement>('#error')!;
  message.hidden = false;
  message.textContent = String(error instanceof Error ? error.message : error);
}

window.addEventListener('keydown', (event) => {
  switch (event.key.toLowerCase()) {
    case 'f':
      if (document.fullscreenElement) {
        void document.exitFullscreen();
      } else {
        void document.documentElement.requestFullscreen();
      }
      break;
    case 'g':
      state = triggerGong(state);
      publish(state);
      break;
    case 'w':
      state = triggerWiper(state);
      publish(state);
      break;
    case 'b':
      state = { ...state, glass: !state.glass };
      publish(state);
      break;
  }
});
