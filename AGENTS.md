<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Translation runs only on the server (`src/lib/translate.server.ts`, called through `translateChunk`), one piece per request, and the browser sends pieces one after another. Why: one short request per piece cannot hit the request timeout.
- Piece size comes from `CHUNK_SIZE` in `src/lib/chunking.ts`; never translate a whole lecture in one call. Why: owner's rule against timeouts.
- Supadata is called from the server (`fetchTranscript`) with the visitor's own key passed per call and never stored or logged server-side. Why: avoids browser cross-origin failures while the key stays on the device.
- Hindi voice uses the device voice via `HindiSpeaker` in `src/lib/speech.ts`; the YouTube player stays muted and its clock drives which piece is spoken. Why: free, unlimited voice-over that stays in step with the video.
- Lectures and the API key live in localStorage (`src/lib/saved.ts`), read only in effects or handlers. Why: owner asked for on-device storage; SSR has no localStorage.
- All visible text goes through `src/lib/i18n.tsx` with an English and a Hindi string. Why: the app is bilingual.
- Voice, speed, original-sound and target-language choices live in `SettingsProvider` (`src/lib/settings-context.tsx`), edited in `SettingsPanel` and read by `Studio`. Why: the Settings panel sits in the header, outside the studio.
- The public gallery is read only through `src/lib/feed.server.ts` (admin client) and shaped by the pure `buildFeed` in `src/lib/feed.ts`; never open `library_items` or `profiles` to other users with a policy. Why: cards must not leak owner ids, storage paths or private items.
- Another creator's public upload is played through its item id (`openPublicUpload`, `preparePublicUpload`), never by handing the browser its storage path. Why: the videos storage stays private.
- A link's script comes from, in order: the shared cache, YouTube's own captions read key-free on the server (`youtube-captions.server.ts`), Supadata when the visitor saved a key, then a script the visitor pastes (`preparePasted`). Why: the Supadata key is optional and no link may dead-end.
- Never read YouTube through a public CORS proxy or from the browser. Why: YouTube blocks cross-origin reads and shared proxies are unreliable and see every request.
- A pasted script is saved under `<video key>:p:<hash of its pieces>`, never under the plain video key. Why: visitors must not be able to replace the script everyone else gets for a video.
