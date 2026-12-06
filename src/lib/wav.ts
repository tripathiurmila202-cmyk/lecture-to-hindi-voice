const HEADER = 44;

/** Wraps raw 16-bit mono sound in a WAV file header so browsers can play it. */
export function pcmToWav(pcm: Uint8Array, sampleRate = 24000): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(HEADER + pcm.length);
  const view = new DataView(out.buffer);
  const ascii = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i));
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + pcm.length, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, pcm.length, true);
  out.set(pcm, HEADER);
  return out;
}

/** Joins WAV files made by pcmToWav, in order, into one WAV file. */
export function joinWavs(files: ArrayBuffer[], sampleRate = 24000): Uint8Array<ArrayBuffer> {
  const bodies = files.map((f) => new Uint8Array(f).subarray(HEADER));
  const pcm = new Uint8Array(bodies.reduce((n, b) => n + b.length, 0));
  let at = 0;
  for (const b of bodies) {
    pcm.set(b, at);
    at += b.length;
  }
  return pcmToWav(pcm, sampleRate);
}
