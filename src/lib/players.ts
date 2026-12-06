// One interface over the YouTube player and the browser's own video player. Browser-only.
import { loadYouTube } from "./youtube-player";

export interface LecturePlayer {
  time(): number;
  duration(): number;
  state(): "playing" | "paused" | "other";
  title(): string;
  play(): void;
  pause(): void;
  /** Lets the original sound through quietly, or mutes it. */
  setOriginalAudio(on: boolean): void;
  setRate(rate: number): void;
  destroy(): void;
}

export async function createYouTubePlayer(mount: HTMLElement, videoId: string, onError: () => void): Promise<LecturePlayer> {
  const YT = await loadYouTube();
  const target = document.createElement("div");
  mount.appendChild(target);
  const p = new YT.Player(target, {
    videoId,
    width: "100%",
    height: "100%",
    playerVars: { autoplay: 1, mute: 1, playsinline: 1, rel: 0 },
    events: {
      onReady: (e) => {
        e.target.mute();
        e.target.playVideo();
      },
      onError: () => onError(),
    },
  });
  const ready = () => typeof p.getPlayerState === "function";
  return {
    time: () => (ready() ? p.getCurrentTime() : 0),
    duration: () => (ready() ? p.getDuration() : 0),
    state: () => {
      const s = ready() ? p.getPlayerState() : -1;
      return s === 1 ? "playing" : s === 2 ? "paused" : "other";
    },
    title: () => (ready() ? (p.getVideoData().title ?? "") : ""),
    play: () => ready() && p.playVideo(),
    pause: () => ready() && p.pauseVideo(),
    setOriginalAudio: (on) => {
      if (!ready()) return;
      if (on) {
        p.unMute();
        p.setVolume(20);
      } else p.mute();
    },
    setRate: (rate) => ready() && p.setPlaybackRate(rate),
    destroy: () => p.destroy(),
  };
}

export function createFilePlayer(mount: HTMLElement, src: string, onError: () => void): LecturePlayer {
  const v = document.createElement("video");
  v.src = src;
  v.controls = true;
  v.muted = true;
  v.playsInline = true;
  v.autoplay = true;
  v.className = "size-full bg-black object-contain";
  v.addEventListener("error", onError);
  mount.appendChild(v);
  return {
    time: () => v.currentTime,
    duration: () => (Number.isFinite(v.duration) ? v.duration : 0),
    state: () => (v.ended ? "other" : v.paused ? "paused" : v.readyState >= 2 ? "playing" : "other"),
    title: () => "",
    play: () => void v.play().catch(() => undefined),
    pause: () => v.pause(),
    setOriginalAudio: (on) => {
      v.muted = !on;
      v.volume = 0.2;
    },
    setRate: (rate) => {
      v.playbackRate = rate;
    },
    destroy: () => {
      v.removeEventListener("error", onError);
      v.pause();
      v.removeAttribute("src");
      v.load();
      v.remove();
    },
  };
}
