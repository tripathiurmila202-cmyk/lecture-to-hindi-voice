import { useEffect, useState } from "react";
import { Check, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLang } from "@/lib/i18n";
import { API_KEY_STORAGE } from "@/lib/saved";

export function ApiKeyBar() {
  const { t } = useLang();
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(API_KEY_STORAGE);
    if (stored) {
      setValue(stored);
      setSaved(true);
    }
  }, []);

  return (
    <form
      className="rounded-xl border bg-card p-3 shadow-xs"
      onSubmit={(e) => {
        e.preventDefault();
        const key = value.trim();
        if (key) window.localStorage.setItem(API_KEY_STORAGE, key);
        else window.localStorage.removeItem(API_KEY_STORAGE);
        setSaved(Boolean(key));
      }}
    >
      <label htmlFor="supadata-key" className="flex items-center gap-1.5 text-sm font-semibold">
        <KeyRound className="size-4 shrink-0 text-accent-strong" aria-hidden />
        {t("keyLabel")}
      </label>
      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Input
          id="supadata-key"
          type="password"
          autoComplete="off"
          value={value}
          placeholder={t("keyPlaceholder")}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          className="h-10 min-w-0"
        />
        <Button type="submit" className="h-10 shrink-0">
          {t("save")}
        </Button>
      </div>
      <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground" aria-live="polite">
        {saved ? (
          <>
            <Check className="size-3.5 shrink-0 text-success" aria-hidden />
            <span className="text-success">{t("saved")}</span>
          </>
        ) : (
          t("keyHelp")
        )}
      </p>
    </form>
  );
}
