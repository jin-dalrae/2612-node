import { Soundscape } from './audio';
import { loadState, publish, ShowState, subscribe, surfaces, triggerGong, triggerWiper } from './shared';

const autoGongSeconds = 30;
const autoWiperSeconds = 15;

let state = loadState();
let audio: Soundscape | null = null;

const surfaceRow = document.querySelector<HTMLDivElement>('#surfaces')!;
for (const surface of Object.values(surfaces)) {
  const button = document.createElement('button');
  button.textContent = `Open ${surface.label} (${surface.width}×${surface.height})`;
  button.addEventListener('click', () => {
    const features = `popup,width=${surface.width / 2},height=${surface.height / 2}`;
    window.open(`display.html?surface=${surface.id}`, surface.id, features);
  });
  surfaceRow.append(button);
}

function apply(next: ShowState): void {
  if (next.gongAt !== state.gongAt) {
    audio?.gong();
  }
  state = next;
  glassButton.classList.toggle('on', state.glass);
}

function change(next: ShowState): void {
  apply(next);
  publish(state);
}

subscribe(apply);

const audioButton = document.querySelector<HTMLButtonElement>('#audio')!;
audioButton.addEventListener('click', async () => {
  audio ??= new Soundscape();
  if (audio.running) {
    await audio.stop();
  } else {
    await audio.start();
    audio.setVolume(Number(volume.value));
  }
  audioButton.textContent = audio.running ? 'Stop audio' : 'Start audio';
  audioButton.classList.toggle('on', audio.running);
});

const volume = document.querySelector<HTMLInputElement>('#volume')!;
volume.addEventListener('input', () => audio?.setVolume(Number(volume.value)));

const glassButton = document.querySelector<HTMLButtonElement>('#glass')!;
glassButton.classList.toggle('on', state.glass);
const gong = () => change(triggerGong(state));
const wiper = () => change(triggerWiper(state));
const glass = () => change({ ...state, glass: !state.glass });
document.querySelector('#gong')!.addEventListener('click', gong);
document.querySelector('#wiper')!.addEventListener('click', wiper);
glassButton.addEventListener('click', glass);

window.addEventListener('keydown', (event) => {
  const actions: Record<string, () => void> = { g: gong, w: wiper, b: glass };
  actions[event.key.toLowerCase()]?.();
});

const auto = document.querySelector<HTMLInputElement>('#auto')!;
setInterval(() => {
  if (!auto.checked) {
    return;
  }
  const now = Date.now();
  if (now - state.gongAt > autoGongSeconds * 1000) {
    gong();
  } else if (now - state.wiperAt > autoWiperSeconds * 1000) {
    wiper();
  }
}, 1000);
