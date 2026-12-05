const SIDES = ['front', 'right', 'back', 'left'] as const;
const PX = 1280;
const statusEl = document.getElementById('status')!;

const sideUrl = (epoch: number, view?: string) =>
  `side.html?clean&epoch=${epoch}${view ? `&view=${view}` : ''}`;

/** A start time slightly ahead, so every window has loaded before the run begins. */
const nextEpoch = () => Date.now() + 2000;
/** The run the launched windows are playing; single sides join it instead of restarting. */
let runEpoch: number | null = null;

function openWindow(url: string, name: string, w: number, h: number, left: number, top = 0) {
  return window.open(url, name, `popup,width=${w},height=${h},left=${left},top=${top}`);
}

document.getElementById('open-four')!.addEventListener('click', () => {
  const epoch = (runEpoch = nextEpoch());
  const opened = SIDES.filter((side, i) => openWindow(sideUrl(epoch, side), `cube-${side}`, PX, PX, i * PX));
  statusEl.textContent =
    opened.length === SIDES.length
      ? 'Four windows open: front, right, back, left. Move each onto its LED output and press F.'
      : `Only ${opened.length} of 4 windows opened. Allow pop-ups for this page, then press the button again.`;
});

document.getElementById('open-strip')!.addEventListener('click', () => {
  const win = openWindow(sideUrl((runEpoch = nextEpoch())), 'cube-strip', PX * SIDES.length, PX, 0);
  statusEl.textContent = win
    ? 'Strip open: crop four 1280 × 1280 squares, left to right = front, right, back, left.'
    : 'The window was blocked. Allow pop-ups for this page, then try again.';
});

for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-side]')) {
  const side = a.dataset.side!;
  a.href = sideUrl(Date.now(), side);
  a.addEventListener('click', (e) => {
    e.preventDefault();
    openWindow(sideUrl((runEpoch ??= nextEpoch()), side), `cube-${side}`, PX, PX, SIDES.indexOf(side as never) * PX);
  });
}

(document.getElementById('preview') as HTMLIFrameElement).src = 'side.html?clean&start=100';
