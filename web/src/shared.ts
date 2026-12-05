export type SurfaceId = 'ceiling' | 'circle-1' | 'circle-2';

export interface Surface {
  id: SurfaceId;
  label: string;
  width: number;
  height: number;
  side: boolean;
  warp: number;
}

// Render sizes are the README's ~0.55x real-time scale of the NODE LED surfaces.
export const surfaces: Record<SurfaceId, Surface> = {
  ceiling: { id: 'ceiling', label: 'Glass roof', width: 1920, height: 800, side: false, warp: 0 },
  'circle-1': { id: 'circle-1', label: 'Circle 1', width: 1024, height: 1024, side: true, warp: 0.38 },
  'circle-2': { id: 'circle-2', label: 'Circle 2', width: 1024, height: 1024, side: true, warp: 0.38 },
};

export const sweepSeconds = 0.82;
export const wetnessRecoverySeconds = 4.2;
export const wiperCycle = 2 * sweepSeconds + wetnessRecoverySeconds;

export interface ShowState {
  epoch: number;
  gongAt: number;
  wiperAt: number;
  glass: boolean;
}

const storageKey = 'rainlight-state';
const channel = new BroadcastChannel('rainlight');

export function loadState(): ShowState {
  const stored = localStorage.getItem(storageKey);
  if (stored) {
    return JSON.parse(stored) as ShowState;
  }
  const fresh: ShowState = { epoch: Date.now(), gongAt: -1e9, wiperAt: -1e9, glass: true };
  localStorage.setItem(storageKey, JSON.stringify(fresh));
  return fresh;
}

export function showTime(state: ShowState, now = Date.now()): number {
  return (now - state.epoch) / 1000;
}

export function publish(state: ShowState): void {
  localStorage.setItem(storageKey, JSON.stringify(state));
  channel.postMessage(state);
}

export function subscribe(listener: (state: ShowState) => void): void {
  channel.addEventListener('message', (event: MessageEvent<ShowState>) => listener(event.data));
}

export function triggerGong(state: ShowState): ShowState {
  return { ...state, gongAt: Date.now() };
}

export function triggerWiper(state: ShowState): ShowState {
  if ((Date.now() - state.wiperAt) / 1000 < wiperCycle) {
    return state;
  }
  return { ...state, wiperAt: Date.now() };
}

export function gongEnvelope(state: ShowState, now = Date.now()): number {
  const since = (now - state.gongAt) / 1000;
  return smoothstep(0, 0.25, since) * (1 - smoothstep(0.25, 1.6, since));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
