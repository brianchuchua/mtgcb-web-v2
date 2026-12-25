// Tells when a device cannot keep up, from the time between drawn frames. The engine asks for
// one every 33 ms or so. A single long gap is a page doing something else, so it goes by the
// middle gap of a few seconds of frames.
export const PACE_FRAMES = 90;
export const SLOW_FRAME_MS = 60;

export const createPaceWatch = () => {
  let gaps: number[] = [];
  return (gap: number): boolean => {
    gaps.push(gap);
    if (gaps.length < PACE_FRAMES) return false;
    const middle = [...gaps].sort((a, b) => a - b)[Math.floor(PACE_FRAMES / 2)];
    gaps = [];
    return middle > SLOW_FRAME_MS;
  };
};
