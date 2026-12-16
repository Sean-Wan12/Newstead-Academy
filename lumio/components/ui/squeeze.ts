// The motion behind the sliding pill and the switch thumb.
// The edge facing the direction of travel is pulled by a stiff spring and the other edge by a soft one,
// so the shape stretches while it moves, and gets shorter as it stretches. Longer jumps stretch more.
// The springs are worked out up front and played with the Web Animations API, so an interrupted
// move can pick up from its exact position and speed.

// For a vertical slide the axes swap: left and right hold top and bottom, top and height hold left and width.
export type Box = { left: number; right: number; top: number; height: number };
type Spring = { at: number; v: number };
type Frame = { left: Spring; right: Spring; top: Spring; height: Spring; squeeze: Spring };

const LEAD = { k: 520, c: 34 };
const TRAIL = { k: 210, c: 25 };
const SQUEEZE = { k: 900, c: 34 };
const STEP = 1 / 240;
const STEPS_PER_FRAME = 4;
const FRAME_MS = STEP * STEPS_PER_FRAME * 1000;
const MAX_FRAMES = 60;

const still = (at: number): Spring => ({ at, v: 0 });
const rest = (b: Box): Frame => ({ left: still(b.left), right: still(b.right), top: still(b.top), height: still(b.height), squeeze: still(1) });

function pull(s: Spring, to: number, { k, c }: { k: number; c: number }): Spring {
  const v = s.v + (k * (to - s.at) - c * s.v) * STEP;
  return { at: s.at + v * STEP, v };
}

const settled = (s: Spring, to: number, near: number) => Math.abs(s.at - to) < near && Math.abs(s.v) < near * 20;

function simulate(from: Frame, to: Box, limit: { min: number; max: number }, most: number): Frame[] {
  const goingRight = to.left + to.right >= from.left.at + from.right.at;
  const startWidth = from.right.at - from.left.at;
  const startMiddle = (from.left.at + from.right.at) / 2;
  const travel = (to.left + to.right) / 2 - startMiddle;
  const frames = [from];
  let f = from;

  while (frames.length < MAX_FRAMES) {
    for (let i = 0; i < STEPS_PER_FRAME; i++) {
      const left = pull(f.left, to.left, goingRight ? TRAIL : LEAD);
      const right = pull(f.right, to.right, goingRight ? LEAD : TRAIL);
      // Stay inside the tray: the overshoot squashes against its wall.
      if (left.at < limit.min) Object.assign(left, still(limit.min));
      if (right.at > limit.max) Object.assign(right, still(limit.max));

      const progress = travel ? Math.min(1, Math.max(0, ((left.at + right.at) / 2 - startMiddle) / travel)) : 1;
      const natural = startWidth + (to.right - to.left - startWidth) * progress;
      const stretch = Math.max(0, (right.at - left.at) / Math.max(1, natural) - 1);
      f = {
        left,
        right,
        top: pull(f.top, to.top, TRAIL),
        height: pull(f.height, to.height, TRAIL),
        squeeze: pull(f.squeeze, 1 - Math.min(most, stretch * 0.7), SQUEEZE),
      };
    }
    frames.push(f);
    if (settled(f.left, to.left, 0.3) && settled(f.right, to.right, 0.3) && settled(f.top, to.top, 0.3) && settled(f.squeeze, 1, 0.01)) break;
  }
  frames.push(rest(to));
  return frames;
}

function css(f: Frame, vertical: boolean) {
  const height = f.height.at * f.squeeze.at;
  if (vertical) {
    return {
      transform: `translate(${(f.top.at + (f.height.at - height) / 2).toFixed(2)}px, ${f.left.at.toFixed(2)}px)`,
      width: `${height.toFixed(2)}px`,
      height: `${Math.max(0, f.right.at - f.left.at).toFixed(2)}px`,
    };
  }
  return {
    transform: `translate(${f.left.at.toFixed(2)}px, ${(f.top.at + (f.height.at - height) / 2).toFixed(2)}px)`,
    width: `${Math.max(0, f.right.at - f.left.at).toFixed(2)}px`,
    height: `${height.toFixed(2)}px`,
  };
}

const same = (a: Box, b: Box) =>
  Math.abs(a.left - b.left) < 0.5 && Math.abs(a.right - b.right) < 0.5 && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.height - b.height) < 0.5;

export function createSqueezer(el: HTMLElement, vertical = false) {
  // Sideways shapes are wide already, so a smaller pinch reads the same.
  const most = vertical ? 0.22 : 0.42;
  let target: Box | null = null;
  let frames: Frame[] = [];
  let playing: Animation | null = null;

  const current = (): Frame | null => {
    if (playing?.playState === "running") {
      const i = Math.round(Number(playing.currentTime ?? 0) / FRAME_MS);
      return frames[Math.min(i, frames.length - 1)];
    }
    return target && rest(target);
  };

  return {
    move(to: Box, limit: { min: number; max: number }, instant = false) {
      if (target && same(target, to)) return;
      const from = current();
      playing?.cancel();
      playing = null;
      target = to;
      Object.assign(el.style, css(rest(to), vertical));
      if (!from || instant || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      frames = simulate(from, to, limit, most);
      playing = el.animate(frames.map((f) => css(f, vertical)), { duration: (frames.length - 1) * FRAME_MS, easing: "linear" });
    },
    stop() {
      playing?.cancel();
    },
  };
}
