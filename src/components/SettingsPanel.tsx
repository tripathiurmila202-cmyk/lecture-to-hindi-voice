import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Settings } from "lucide-react";
import { ApiKeyBar } from "@/components/ApiKeyBar";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { VoiceSettings } from "@/components/VoiceSettings";
import { useLang } from "@/lib/i18n";
import { SPEEDS } from "@/lib/settings";
import { useSettings } from "@/lib/settings-context";

/** The ⚙️ button in the header and the panel with every secondary control. */
export function SettingsPanel() {
  const { t } = useLang();
  const { voice, setVoice, prefs, update } = useSettings();
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label={t("settings")}
          title={t("settings")}
          className="grid size-9 shrink-0 place-items-center rounded-full border bg-card hover:bg-muted"
        >
          <Settings className="size-4 text-accent-strong" aria-hidden />
        </button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="font-display text-2xl">{t("settings")}</SheetTitle>
          <SheetDescription>{t("settingsIntro")}</SheetDescription>
        </SheetHeader>
        <div className="space-y-6 px-4 pb-8">
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t("voiceTitle")}</h3>
            <VoiceSettings key={voice.mode + prefs.target} lang={prefs.target} choice={voice} onChange={setVoice} />
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold">{t("playback")}</h3>
            <div role="group" aria-label={t("speed")} className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-sm text-muted-foreground">{t("speed")}</span>
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={prefs.rate === s}
                  onClick={() => update({ rate: s })}
                  className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
                    prefs.rate === s
                      ? "border-primary bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>
            <label className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm">
              {t("originalAudio")}
              <Switch checked={prefs.originalAudio} onCheckedChange={(on) => update({ originalAudio: on })} />
            </label>
          </section>

          <ApiKeyBar which="supadata" />

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t("moreTools")}</h3>
            <Link
              to="/tools"
              onClick={() => setOpen(false)}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border bg-card px-3 py-3 text-sm hover:bg-muted"
            >
              <span className="min-w-0">
                <span className="block font-semibold">{t("toolsOpen")}</span>
                <span className="block text-xs text-muted-foreground">{t("toolsIntro")}</span>
              </span>
              <ChevronRight className="size-4 shrink-0" aria-hidden />
            </Link>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
