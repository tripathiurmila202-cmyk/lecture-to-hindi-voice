import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { ClipboardPaste, Download, Globe, Link2, Loader2, Lock, Play, Upload, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { VOICE_ERRORS, storedGeminiKey } from "@/components/VoiceSettings";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { youtubeId } from "@/lib/chunking";
import { useLang, type StringKey } from "@/lib/i18n";
import { LANGUAGES, language, type LangCode } from "@/lib/languages";
import { createFilePlayer, createTextPlayer, createYouTubePlayer, type LecturePlayer } from "@/lib/players";
import { API_KEY_STORAGE, type SavedLecture } from "@/lib/saved";
import { openPublicUpload, preparePublicUpload } from "@/lib/feed.functions";
import { type VoiceChoice } from "@/lib/settings";
import { useSettings } from "@/lib/settings-context";
import { DeviceSpeaker, PremiumSpeaker, type Speaker } from "@/lib/speakers";
import { unlockSpeech } from "@/lib/speech";
import { dubPiece, loadTranslation, prepareLink, preparePasted, prepareUpload, translatePiece } from "@/lib/studio.functions";
import { joinWavs } from "@/lib/wav";

type Kind = "video" | "short";
type Source =
  | { type: "youtube"; videoId: string; url: string }
  | { type: "link"; url: string; /** Where the video plays from; null when only its words can be read aloud. */ playUrl: string | null }
  | { type: "upload"; path: string; playUrl: string; title: string; /** Set when it is another creator's public upload. */ publicId?: string };

interface Chunk {
  text: string;
  /** Seconds into the video; -1 until known. */
  start: number;
  /** The translation; null until it is ready. */
  out: string | null;
}

interface Session {
  run: number;
  source: Source;
  kind: Kind;
  lang: LangCode;
  videoKey: string;
  /** null leaves the saved choice as it is. */
  isPublic: boolean | null;
}

/** A library item to load into the studio. */
export interface StudioPreset {
  kind: Kind;
  source: "youtube" | "link" | "upload";
  url: string | null;
  storagePath: string | null;
  title: string;
  lang: string;
  /** The saved Public / Private choice; null for an item picked from the public gallery. */
  isPublic: boolean | null;
  /** A public upload from the gallery, played through its public id. */
  publicId?: string;
}

const MAX_UPLOAD = 50 * 1024 * 1024;
const MIN_PASTE = 20;
const MAX_PASTE = 200_000;
const PREPARE_ERRORS: Record<string, StringKey> = {
  key: "errKey",
  needKey: "needKey",
  limit: "errLimit",
  none: "errNone",
  failed: "errFailed",
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Studio({ onSave, preset }: { onSave: (l: SavedLecture) => void; preset: StudioPreset | null }) {
  const { t, lang: uiLang } = useLang();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { voice, prefs, update } = useSettings();
  const { target, rate, originalAudio } = prefs;
  const prepLink = useServerFn(prepareLink);
  const prepPasted = useServerFn(preparePasted);
  const prepUpload = useServerFn(prepareUpload);
  const prepPublic = useServerFn(preparePublicUpload);
  const openPublic = useServerFn(openPublicUpload);
  const loadSaved = useServerFn(loadTranslation);
  const translate = useServerFn(translatePiece);
  const dub = useServerFn(dubPiece);

  const [mode, setMode] = useState<"link" | "upload">("link");
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [stored, setStored] = useState<{ path: string; title: string; playUrl: string | null; publicId?: string } | null>(null);
  const [visibility, setVisibility] = useState<boolean | null>(false);
  const [kind, setKind] = useState<Kind>("video");

  const [session, setSession] = useState<Session | null>(null);
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const [busy, setBusy] = useState<"upload" | "fetch" | null>(null);
  const [message, setMessage] = useState<StringKey | null>(null);
  /** Shown when a link's words could not be read automatically. */
  const [pasteOffer, setPasteOffer] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [details, setDetails] = useState<{ title: string; channel: string; thumbnail: string | null } | null>(null);
  const [voiceNote, setVoiceNote] = useState<StringKey | null>(null);
  const [cached, setCached] = useState(false);
  const [stalled, setStalled] = useState(false);
  const [active, setActive] = useState(-1);
  const [holding, setHolding] = useState(false);
  const [download, setDownload] = useState<{ done: number; total: number } | null>(null);

  const mountRef = useRef<HTMLDivElement>(null);
  const speakerRef = useRef<Speaker | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const chunksRef = useRef<Chunk[]>([]);
  const runRef = useRef(0);
  const priorityRef = useRef(0);
  const heldRef = useRef<"wait" | "speech" | null>(null);
  const spokenRef = useRef(-1);
  const speakingRef = useRef(-1);
  const timedRef = useRef(true);
  const metaRef = useRef({ createdAt: 0, title: "" });
  const rateRef = useRef(1);
  const audioRef = useRef(false);
  const objectUrlRef = useRef<string | null>(null);
  const userIdRef = useRef<string | undefined>(undefined);
  userIdRef.current = user?.id;
  const tRef = useRef(t);
  tRef.current = t;
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  rateRef.current = rate;
  audioRef.current = originalAudio;

  useEffect(() => {
    if (!preset) return;
    setKind(preset.kind);
    setVisibility(preset.isPublic);
    update({ target: language(preset.lang).code });
    if (preset.source === "upload" && (preset.storagePath || preset.publicId)) {
      setMode("upload");
      setFile(null);
      setStored({
        path: preset.storagePath ?? "",
        title: preset.title,
        playUrl: null,
        ...(preset.publicId ? { publicId: preset.publicId } : {}),
      });
    } else {
      setMode("link");
      setLink(preset.url ?? "");
      setPasteOffer(false);
    }
  }, [preset, update]);

  const setAll = useCallback((next: Chunk[]) => {
    chunksRef.current = next;
    setChunks(next);
  }, []);

  /** Keeps the lecture on this device and, for signed-in users, in My Library. */
  const saveProgress = useCallback((toLibrary: boolean) => {
    const s = sessionRef.current;
    const list = chunksRef.current;
    if (!s || !list.length) return;
    const url = s.source.type === "upload" ? undefined : s.source.url;
    const title = metaRef.current.title || (s.source.type === "upload" ? s.source.title : url) || "Video";
    const done = list.filter((c) => c.out);
    if (done.length) {
      onSaveRef.current({
        id: `${s.videoKey}-${s.lang}`,
        title: `${title} · ${language(s.lang).native}`,
        source: s.source.type === "youtube" ? "youtube" : "video",
        ...(url ? { url } : {}),
        createdAt: metaRef.current.createdAt,
        original: list.map((c) => c.text).join("\n\n"),
        hindi: done.map((c) => c.out).join("\n\n"),
      });
    }
    const userId = userIdRef.current;
    // Someone else's public upload is only watched; it is not copied into this user's library.
    if (!toLibrary || !userId || (s.source.type === "upload" && s.source.publicId)) return;
    const shared = s.isPublic;
    void supabase
      .from("library_items")
      .upsert(
        {
          user_id: userId,
          kind: s.kind,
          source: s.source.type,
          title,
          url: url ?? null,
          storage_path: s.source.type === "upload" ? s.source.path : null,
          video_key: s.videoKey,
          target_lang: s.lang,
          updated_at: new Date().toISOString(),
          ...(shared === null ? {} : { is_public: shared }),
        },
        { onConflict: "user_id,video_key,target_lang" },
      )
      .then(({ error }) => {
        if (error) console.error("saving to library failed", error.message);
        else if (shared) void queryClient.invalidateQueries({ queryKey: ["feed"] });
      });
  }, [queryClient]);

  const runTranslation = useCallback(
    async (run: number) => {
      setStalled(false);
      while (run === runRef.current) {
        const s = sessionRef.current;
        const list = chunksRef.current;
        const from = priorityRef.current;
        let i = list.findIndex((c, idx) => idx >= from && c.out === null);
        if (i < 0) i = list.findIndex((c) => c.out === null);
        if (i < 0 || !s) return;
        let out = "";
        try {
          const res = await translate({ data: { videoKey: s.videoKey, lang: s.lang, idx: i } });
          if (res.error) throw new Error(res.error);
          out = res.text;
        } catch {
          if (run === runRef.current) setStalled(true);
          return;
        }
        if (run !== runRef.current) return;
        setAll(chunksRef.current.map((c, idx) => (idx === i ? { ...c, out } : c)));
        saveProgress(false);
      }
    },
    [saveProgress, setAll, translate],
  );

  /** Builds the dubbing voice. Call inside a tap so phones allow its sound. */
  const buildSpeaker = (choice: VoiceChoice, lang: LangCode, run: number): Speaker => {
    const device = new DeviceSpeaker(language(lang).bcp, choice.freeVoice);
    if (choice.mode === "free") return device;
    const premium = new PremiumSpeaker(async (i) => {
      // The audio is made from the saved translation, so wait until that piece is translated.
      while (run === runRef.current && chunksRef.current[i]?.out == null) await wait(400);
      const s = sessionRef.current;
      if (run !== runRef.current || !s) return null;
      const res = await dub({
        data: { videoKey: s.videoKey, lang: s.lang, voice: choice.premiumVoice, idx: i, geminiKey: storedGeminiKey() },
      });
      if (res.error === null) return res.url;
      if (run === runRef.current) setVoiceNote(VOICE_ERRORS[res.error] ?? "voiceFailed");
      return null;
    }, device);
    premium.unlock();
    return premium;
  };

  // A voice picked in Settings takes over the video that is playing.
  useEffect(() => {
    setVoiceNote(null);
    const s = sessionRef.current;
    if (!s) return;
    speakerRef.current?.cancel();
    speakerRef.current = buildSpeaker(voice, s.lang, s.run);
    spokenRef.current = -1;
    // The old voice will never report that it finished, so wait for the new one instead.
    if (heldRef.current === "speech") heldRef.current = "wait";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice]);

  /** `pasted` is the script the visitor typed in when the link's words could not be read. */
  const start = async (pasted?: string) => {
    setMessage(null);
    let source: Source | null = null;
    if (mode === "link") {
      const id = youtubeId(link);
      // Any public web address works; one typed without "https://" gets it added.
      const url = link.trim().replace(/^(?:http:\/\/)?(?![a-z][a-z0-9+.-]*:)/i, "https://");
      if (id) source = { type: "youtube", videoId: id, url: `https://www.youtube.com/watch?v=${id}` };
      else if (/^https:\/\/[^\s/]+\.[^\s/]+/.test(url) && url.length <= 1000) source = { type: "link", url, playUrl: null };
      else return setMessage("badLink");
    } else {
      if (!file && !stored) return;
      if (!user && !(stored?.publicId && !file)) return setMessage("needSignIn");
      if (file && (!file.type.startsWith("video/") || file.size > MAX_UPLOAD)) return setMessage("errTooBig");
    }

    unlockSpeech();
    speakerRef.current?.cancel();
    const run = ++runRef.current;
    const lang = target;
    const pickedKind: Kind = /\/(shorts|reels?)\//.test(link) && mode === "link" ? "short" : kind;
    speakerRef.current = buildSpeaker(voice, lang, run);
    sessionRef.current = null;
    metaRef.current = { createdAt: Date.now(), title: "" };
    priorityRef.current = 0;
    heldRef.current = null;
    spokenRef.current = -1;
    speakingRef.current = -1;
    setAll([]);
    setSession(null);
    setActive(-1);
    setHolding(false);
    setStalled(false);
    setCached(false);
    setVoiceNote(null);
    setDownload(null);
    setDetails(null);

    try {
      if (!source) {
        if (file && user) {
          setBusy("upload");
          const ext = file.name.toLowerCase().match(/\.([a-z0-9]{2,5})$/)?.[1] ?? "mp4";
          const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
          const up = await supabase.storage.from("videos").upload(path, file, { contentType: file.type });
          if (run !== runRef.current) return;
          if (up.error) return setMessage("errUpload");
          if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
          const playUrl = URL.createObjectURL(file);
          objectUrlRef.current = playUrl;
          source = { type: "upload", path, playUrl, title: file.name };
          setStored({ path, title: file.name, playUrl });
          setFile(null);
        } else if (stored) {
          let playUrl = stored.playUrl;
          if (!playUrl && stored.publicId) {
            playUrl = (await openPublic({ data: { id: stored.publicId } })).playUrl;
          } else if (!playUrl) {
            const signed = await supabase.storage.from("videos").createSignedUrl(stored.path, 6 * 3600);
            playUrl = signed.data?.signedUrl ?? null;
          }
          if (run !== runRef.current) return;
          if (!playUrl) return setMessage("errPlay");
          source = {
            type: "upload",
            path: stored.path,
            playUrl,
            title: stored.title,
            ...(stored.publicId ? { publicId: stored.publicId } : {}),
          };
        }
      }
      if (!source) return;
      const src = source;
      setBusy("fetch");
      const apiKey = window.localStorage.getItem(API_KEY_STORAGE)?.trim() || undefined;
      const linked = src.type === "youtube" ? ({ type: "youtube", videoId: src.videoId } as const) : src.type === "link" ? ({ type: "link", url: src.url } as const) : null;
      const ask = (jobId?: string) =>
        pasted && linked
          ? prepPasted({ data: { source: linked, text: pasted } })
          : src.type === "upload"
          ? src.publicId
            ? prepPublic({ data: { id: src.publicId, apiKey, jobId } })
            : prepUpload({ data: { path: src.path, apiKey, jobId } })
          : prepLink({
              data: {
                source: src.type === "youtube" ? { type: "youtube", videoId: src.videoId } : { type: "link", url: src.url },
                apiKey,
                jobId,
              },
            });
      let res = await ask();
      let media = res.status === "error" ? undefined : res.media;
      for (let tries = 0; res.status === "pending" && tries < 150; tries++) {
        await wait(2500);
        if (run !== runRef.current) return;
        res = await ask(res.jobId);
        if (res.status !== "error") media = res.media ?? media;
      }
      if (run !== runRef.current) return;
      if (res.status !== "ready") {
        // A link can still be played: the visitor pastes its words instead.
        if (linked) setPasteOffer(true);
        const code = res.status === "error" ? res.code : "failed";
        // A link that is private, blocked or silent: guide the visitor to paste its words or upload the file.
        if (src.type === "link" && code !== "key" && code !== "limit") return setMessage("linkBlocked");
        return setMessage(linked && !pasted && code === "needKey" ? "pasteOffer" : (PREPARE_ERRORS[code] ?? "errFailed"));
      }
      if (!res.pieces.length) return setMessage("errNone");
      setPasteOffer(false);
      setPasteText("");

      const saved = await loadSaved({ data: { videoKey: res.videoKey, lang } });
      if (run !== runRef.current) return;
      const known = new Map(saved.pieces.map((p) => [p.idx, p.text]));
      const pieces: Chunk[] = res.pieces.map((p, i) => ({ text: p.text, start: p.start, out: known.get(i) ?? null }));
      timedRef.current = pieces[0]?.start !== -1;
      if (media?.title) {
        metaRef.current.title = media.title;
        setDetails({ title: media.title, channel: media.channel, thumbnail: media.thumbnail });
      }
      const played: Source = src.type === "link" ? { ...src, playUrl: media?.playUrl ?? null } : src;
      const next: Session = { run, source: played, kind: pickedKind, lang, videoKey: res.videoKey, isPublic: visibility };
      sessionRef.current = next;
      setAll(pieces);
      setCached(pieces.every((p) => p.out !== null));
      setSession(next);
      saveProgress(true);
      void runTranslation(run);
    } catch {
      if (run === runRef.current) setMessage("errFailed");
    } finally {
      if (run === runRef.current) setBusy(null);
    }
  };

  // The video and the clock that keeps the dubbed voice in step with it.
  useEffect(() => {
    if (!session) return;
    const mount = mountRef.current;
    if (!mount) return;
    let cancelled = false;
    let player: LecturePlayer | null = null;
    const applied = { rate: 1, audio: false };
    const fail = () => {
      if (cancelled) return;
      // A link whose video will not play here is still read aloud from its words.
      if (session.source.type === "link" && session.source.playUrl) {
        const next: Session = { ...session, source: { ...session.source, playUrl: null } };
        sessionRef.current = next;
        heldRef.current = null;
        spokenRef.current = -1;
        setHolding(false);
        return setSession(next);
      }
      runRef.current++;
      speakerRef.current?.cancel();
      setMessage(session.source.type === "youtube" ? "errVideo" : "errPlay");
      setSession(null);
    };
    const { source } = session;
    if (source.type === "youtube") {
      void createYouTubePlayer(mount, source.videoId, fail).then((p) => {
        if (cancelled) p.destroy();
        else player = p;
      });
    } else if (source.playUrl) {
      player = createFilePlayer(mount, source.playUrl, fail);
    } else {
      const chars = chunksRef.current.reduce((n, c) => n + c.text.length, 0);
      const say = tRef.current;
      player = createTextPlayer(mount, chars, { play: say("textPlay"), pause: say("textPause"), note: say("readingAloud") });
    }

    const hold = (kind: "wait" | "speech", p: LecturePlayer) => {
      heldRef.current = kind;
      setHolding(true);
      p.pause();
    };
    const release = (p: LecturePlayer) => {
      heldRef.current = null;
      setHolding(false);
      p.play();
    };

    const tick = () => {
      const p = player;
      const speaker = speakerRef.current;
      if (!p || !speaker) return;
      const state = p.state();
      const time = p.time();
      let list = chunksRef.current;
      if (!list.length) return;

      const title = p.title();
      if (title && title !== metaRef.current.title) {
        metaRef.current.title = title;
        saveProgress(true);
      }

      // A script without timings is spread evenly over the video's length.
      const duration = p.duration();
      if (!timedRef.current && list[0]?.start === -1 && duration > 0) {
        const total = list.reduce((n, c) => n + c.text.length, 0);
        let seen = 0;
        list = list.map((c) => {
          const startAt = (seen / total) * duration;
          seen += c.text.length;
          return { ...c, start: startAt };
        });
        setAll(list);
      }

      if (state === "playing") {
        if (applied.rate !== rateRef.current) {
          applied.rate = rateRef.current;
          p.setRate(applied.rate);
        }
        if (applied.audio !== audioRef.current) {
          applied.audio = audioRef.current;
          p.setOriginalAudio(applied.audio);
        }
      }
      speaker.rate = rateRef.current;

      let i = 0;
      for (let k = 0; k < list.length; k++) if ((list[k]?.start ?? 0) <= time) i = k;
      priorityRef.current = i;
      speaker.prepare(i);
      if (i + 1 < list.length) speaker.prepare(i + 1);
      const ready = list[i]?.out != null && speaker.isReady(i);

      if (heldRef.current && p.userPaused?.()) {
        // Paused by the person while the app was holding for the voice: stop the voice too.
        speaker.cancel();
        spokenRef.current = -1;
        heldRef.current = null;
        setHolding(false);
        return;
      }
      if (heldRef.current) {
        if (state === "playing") {
          heldRef.current = null;
          setHolding(false);
        } else {
          if (heldRef.current === "wait" && ready) release(p);
          return;
        }
      }
      if (state === "paused") {
        if (speaker.speaking) {
          speaker.cancel();
          spokenRef.current = -1;
        }
        return;
      }
      if (state !== "playing") return;

      if (speaker.speaking) {
        const j = speakingRef.current;
        if (i === j) return;
        if (i === j + 1) return hold("speech", p);
        speaker.cancel();
      }
      if (i === spokenRef.current) return;
      if (!ready) return hold("wait", p);

      spokenRef.current = i;
      speakingRef.current = i;
      setActive(i);
      speaker.speak(i, list[i]?.out ?? "", () => {
        if (heldRef.current === "speech" && player) release(player);
      });
    };
    const timer = window.setInterval(tick, 250);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      speakerRef.current?.cancel();
      player?.destroy();
      mount.replaceChildren();
    };
  }, [session, setAll, saveProgress]);

  useEffect(
    () => () => {
      runRef.current++;
      speakerRef.current?.cancel();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    },
    [],
  );

  const done = chunks.filter((c) => c.out !== null).length;
  const total = chunks.length;
  const allDone = total > 0 && done === total;
  const current = active >= 0 ? chunks[active] : undefined;
  const info = language(target);
  const canDownload = allDone && voice.mode === "premium" && !download;

  const downloadAudio = async () => {
    const s = sessionRef.current;
    if (!s || !canDownload) return;
    const run = runRef.current;
    const count = chunksRef.current.length;
    setVoiceNote(null);
    setDownload({ done: 0, total: count });
    try {
      const files: ArrayBuffer[] = [];
      for (let i = 0; i < count; i++) {
        const res = await dub({
          data: { videoKey: s.videoKey, lang: s.lang, voice: voice.premiumVoice, idx: i, geminiKey: storedGeminiKey() },
        });
        if (run !== runRef.current) return;
        if (res.error !== null) return setVoiceNote(VOICE_ERRORS[res.error] ?? "voiceFailed");
        const audio = await fetch(res.url);
        if (!audio.ok) return setVoiceNote("voiceFailed");
        files.push(await audio.arrayBuffer());
        setDownload({ done: i + 1, total: count });
      }
      const url = URL.createObjectURL(new Blob([joinWavs(files)], { type: "audio/wav" }));
      const a = document.createElement("a");
      a.href = url;
      const safe = (metaRef.current.title || "video").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 50);
      a.download = `${safe || "video"}-${s.lang}-${voice.premiumVoice}.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch {
      setVoiceNote("voiceFailed");
    } finally {
      setDownload(null);
    }
  };

  const pill = (on: boolean) =>
    `flex min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-sm font-medium transition-colors ${
      on ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground"
    }`;

  return (
    <div className="space-y-3">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={mode === "link"} className={pill(mode === "link")} onClick={() => setMode("link")}>
            <Link2 className="size-4 shrink-0" aria-hidden />
            {t("srcLink")}
          </button>
          <button type="button" aria-pressed={mode === "upload"} className={pill(mode === "upload")} onClick={() => setMode("upload")}>
            <Upload className="size-4 shrink-0" aria-hidden />
            {t("srcUpload")}
          </button>
        </div>

        {mode === "link" ? (
          <div className="space-y-1.5">
            <label htmlFor="yt-link" className="text-sm font-semibold">
              {t("tabYoutube")}
            </label>
            <Input
              id="yt-link"
              type="url"
              inputMode="url"
              value={link}
              placeholder={t("linkPlaceholder")}
              onChange={(e) => {
                setLink(e.target.value);
                setPasteOffer(false);
                setMessage(null);
                setVisibility((v) => v ?? false);
              }}
              className="h-11"
            />
          </div>
        ) : user ? (
          <div className="space-y-1.5">
            <label htmlFor="video-file" className="text-sm font-semibold">
              {t("chooseFile")}
            </label>
            <Input
              id="video-file"
              type="file"
              accept="video/mp4,video/quicktime,video/webm,video/*"
              className="h-11"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setStored(null);
                setVisibility((v) => v ?? false);
              }}
            />
            {stored && !file && (
              <p className="truncate text-xs text-muted-foreground">
                {t(stored.publicId ? "sharedVideo" : "savedUpload", { name: stored.title })}
              </p>
            )}
          </div>
        ) : stored?.publicId ? (
          <p className="truncate rounded-lg border bg-card px-3 py-2 text-sm">{t("sharedVideo", { name: stored.title })}</p>
        ) : (
          <p className="rounded-lg border border-accent bg-accent/20 px-3 py-2 text-sm">
            {t("needSignIn")}{" "}
            <Link to="/auth" className="font-semibold underline">
              {t("signIn")}
            </Link>
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={kind === "video"} className={pill(kind === "video")} onClick={() => setKind("video")}>
            {t("kindVideo")}
          </button>
          <button type="button" aria-pressed={kind === "short"} className={pill(kind === "short")} onClick={() => setKind("short")}>
            {t("kindShort")}
          </button>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="target-lang" className="text-sm font-semibold">
            {t("targetLang")}
          </label>
          <select
            id="target-lang"
            value={target}
            onChange={(e) => update({ target: language(e.target.value).code })}
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-base"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.native} · {l.name}
              </option>
            ))}
          </select>
        </div>

        {user && visibility !== null && (
          <div role="group" aria-label={t("visLabel")} className="grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={!visibility} className={pill(!visibility)} onClick={() => setVisibility(false)}>
              <Lock className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0">{t("visPrivate")}</span>
            </button>
            <button type="button" aria-pressed={visibility} className={pill(visibility)} onClick={() => setVisibility(true)}>
              <Globe className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0">{t("visPublic")}</span>
            </button>
          </div>
        )}

        <Button
          type="submit"
          size="lg"
          className="h-12 w-full text-base"
          disabled={busy !== null || (mode === "link" ? !link.trim() : (!file && !stored) || (!user && !stored?.publicId))}
        >
          {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Play className="size-5" aria-hidden />}
          {t("translatePlayIn", { lang: uiLang === "hi" ? info.native : info.name })}
        </Button>
      </form>

      {busy && (
        <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm" aria-live="polite">
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
          {t(busy === "upload" ? "uploading" : "fetching")}
        </p>
      )}

      {message && (
        <p
          role={message === "pasteOffer" || message === "linkBlocked" ? "status" : "alert"}
          className={`rounded-lg border px-3 py-2 text-sm ${
            message === "pasteOffer" || message === "linkBlocked" ? "border-accent bg-accent/20" : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {t(message)}
          {message === "linkBlocked" && (
            <Button type="button" size="sm" variant="outline" className="mt-2 flex" onClick={() => { setMode("upload"); setMessage(null); }}>
              <Upload className="size-4" aria-hidden />
              {t("srcUpload")}
            </Button>
          )}
        </p>
      )}

      {pasteOffer && mode === "link" && (
        <form
          className="space-y-2 rounded-xl border bg-card p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void start(pasteText.trim());
          }}
        >
          <label htmlFor="paste-script" className="flex items-center gap-1.5 text-sm font-semibold">
            <ClipboardPaste className="size-4 shrink-0 text-accent-strong" aria-hidden />
            {t("pasteLabel")}
          </label>
          <textarea
            id="paste-script"
            value={pasteText}
            maxLength={MAX_PASTE}
            rows={6}
            placeholder={t("pastePlaceholder")}
            onChange={(e) => setPasteText(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-base leading-relaxed"
          />
          <p className="text-xs text-muted-foreground">{t("pasteHelp")}</p>
          <Button type="submit" className="h-11 w-full" disabled={busy !== null || pasteText.trim().length < MIN_PASTE}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Play className="size-4" aria-hidden />}
            {t("translatePlayIn", { lang: uiLang === "hi" ? info.native : info.name })}
          </Button>
        </form>
      )}

      {session && (
        <div className="space-y-3">
          <div
            ref={mountRef}
            className={`overflow-hidden rounded-xl bg-foreground [&>iframe]:size-full ${
              session.source.type === "link" && !session.source.playUrl
                ? "min-h-20 w-full border"
                : session.kind === "short"
                  ? "mx-auto aspect-[9/16] w-full max-w-xs"
                  : "aspect-video w-full"
            }`}
          />

          {details && (
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
              {details.thumbnail ? (
                <img src={details.thumbnail} alt="" width={96} height={54} loading="lazy" className="h-[54px] w-24 shrink-0 rounded-md bg-muted object-cover" />
              ) : (
                <span className="size-0" />
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{details.title}</p>
                {details.channel && <p className="truncate text-xs text-muted-foreground">{details.channel}</p>}
              </div>
            </div>
          )}

          <div className="rounded-lg bg-muted px-3 py-2 text-sm" aria-live="polite">
            <span>{cached ? t("fromCache") : allDone ? t("allDone") : t("progress", { done, total })}</span>
            <Progress value={total ? (done / total) * 100 : 0} className="mt-2 h-1.5" />
          </div>

          {stalled && (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <span className="min-w-0">{t("errTranslate")}</span>
              <Button size="sm" variant="outline" className="shrink-0" onClick={() => void runTranslation(runRef.current)}>
                {t("continue")}
              </Button>
            </div>
          )}

          {voiceNote && (
            <p role="alert" className="rounded-lg border border-accent bg-accent/20 px-3 py-2 text-sm">
              {t(voiceNote)}
            </p>
          )}

          <div className="space-y-2 rounded-xl border bg-card p-3">
            <div>
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t("subOriginal")}</p>
              <p className="mt-1 max-h-28 overflow-y-auto text-sm leading-relaxed text-muted-foreground">{current?.text ?? "…"}</p>
            </div>
            <div className="border-t pt-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-accent-strong uppercase">
                <Volume2 className="size-4 shrink-0" aria-hidden />
                {t("subTranslated")} · {language(session.lang).native}
              </p>
              <p lang={session.lang} className="mt-1 max-h-40 overflow-y-auto text-base leading-relaxed">
                {current?.out || (holding || active < 0 ? t("waitingDub") : "")}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Button variant="secondary" className="h-11 w-full" disabled={!canDownload} onClick={() => void downloadAudio()}>
              {download ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
              {download ? t("downloadingAudio", download) : t("downloadAudio")}
            </Button>
            {!canDownload && !download && <p className="text-xs text-muted-foreground">{t("downloadNeedsPremium")}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
