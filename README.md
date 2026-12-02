# Lumen

Lumen is a small studio for Gemini: a streaming chat that can paint images into the conversation, a direct image generator, and a template bench for prompts with placeholders like `{subject}`.

All Gemini calls go through Next.js route handlers. The API key never ships to the browser bundle.

## Run it locally

1. Install dependencies:

```bash
npm install
```

2. Create `.env.local` from the example and put your Gemini API key in it. `.env.local` is gitignored. `.env.example` is the only env file in git, and it contains no key.

```bash
cp .env.example .env.local
```

```bash
GEMINI_API_KEY=your_key_here
```

Create a key at [Google AI Studio](https://aistudio.google.com/apikey).

3. Start the dev server:

```bash
npm run dev
```

Open [http://localhost:3847](http://localhost:3847).

Without a key, you can still click through the interface. Mock mode is ignored in production.

```bash
GEMINI_MOCK=true npm run dev
```

## Models

Checked against the [Gemini models](https://ai.google.dev/gemini-api/docs/models) page and the [image generation](https://ai.google.dev/gemini-api/docs/image-generation) guide.

Chat defaults to `gemini-4-hydrogen`. The chat page has a model menu. With a key configured, `GET /api/models` asks Gemini for the models that key can use and keeps the ones that are text chat models. If that call fails, or there is no key, the menu falls back to the current text models from the docs (Gemini 4 Hydrogen, Carbon, Neon, and Argon, plus the current Flash and Flash-Lite models). The choice is stored in this browser under `lumen.chatModel` and sent with each chat request. The server rejects anything that is not a text model, and it rejects an id outside that list.

`GEMINI_TEXT_MODEL` changes the default used when the browser has no saved choice. It does not override a choice already saved in the browser.

Images use `gemini-nano-banana-2.1` (Nano Banana 2.1), the current primary image model. Chat asks the text model to call a `generate_image` tool, which calls that image model, and the picture is streamed back into the thread. `gemini-2.5-flash-image` is the older Nano Banana model. Imagen is shut down and is not used.

Aspect ratio is sent with the image config (`1:1`, `2:3`, `3:2`, `3:4`, `4:3`, `4:5`, `5:4`, `9:16`, `16:9`, `21:9`) at 1K. Variations are separate generations, from 1 to 4, because the model does not reliably honor a count inside one prompt.

`GEMINI_IMAGE_MODEL` overrides the default image model. The image pages can also pick a known image model. Resolution (`512` only on Nano Banana 2, otherwise `1K` / `2K` / `4K`) and thinking level (`MINIMAL`, `MEDIUM`, `HIGH`, where the model allows it) are remembered in this browser. Grounding with Google Search and image search use `googleSearch` and `googleSearch.searchTypes.imageSearch`. Toggles the active model does not support are disabled. Sources from `groundingMetadata` are shown with the result.

Templates can take reference images, sent in order as image 1, image 2, and so on. On Images and Templates, Choose from headshots adds one of the built-in portraits in `public/headshots/`. The list is `src/lib/headshots.ts`. Only include photographs you have the rights to use; replace the files and the manifest together when you swap them. Wildcards are tokens like `__outfit_category__` and `__human_emotion__`, managed under Wildcards and stored in this browser. Random rolls independently for each image. Downloads are named `lumen-yyyyMMddHHmmss.ext` using your local time.

## AtlasCloud (Seedream)

Images and Templates can also generate through AtlasCloud, using `bytedance/seedream-v5.0-pro/edit`. Pick the provider in the image controls; Chat stays on Gemini.

This is an editing model: `images` is required, so at least one reference image must be attached before Generate is enabled. Seedream takes up to 10 references; the app caps uploads at 4 for every provider.

- Keys work exactly like the Gemini key. Settings stores an AtlasCloud key in this browser and sends it as `x-atlascloud-api-key`. `ATLASCLOUD_API_KEY` is the server fallback, and `REQUIRE_USER_KEY=true` turns both fallbacks off. A browser key never falls back to the server key, and one provider's key is never used for the other provider.
- Sizes are fixed `WIDTH*HEIGHT` presets. The picker shows each preset's approximate aspect ratio and billing tier: `2K`, or `1.5K` at or under 2.61M output pixels.
- Thinking (`enabled` / `disabled`) controls the deep-thinking phase of prompt optimization, and `disabled` skips it. Prompt optimization (`standard` / `fast`) trades a little prompt quality for speed. AtlasCloud bills the same either way. Output format is `jpeg` or `png`. All of these are remembered in this browser.
- The API is asynchronous, and so is the app. `POST /api/images` submits each variation and returns prediction ids straight away; the browser then asks `POST /api/images/status` every 2 seconds (every 5 after the first minute) until every job settles. Each request stays short, so a ten-minute job is no harder on the host than a ten-second one, variations appear as they finish, and a proxy with a 60-second idle timeout is not a problem.
- `ATLASCLOUD_TIMEOUT_MS` sets how long the browser keeps asking: 10 minutes by default, up to 30. `Stop waiting` gives up early and keeps whatever finished; the job itself keeps running at AtlasCloud.
- AtlasCloud returns a URL, not bytes, and the request leaves that default alone. The status check downloads the finished image and hands it to the browser as base64, so rendering and downloads need no second origin.
- `ATLASCLOUD_MOCK=true` fakes the responses for local preview, the same way `GEMINI_MOCK` does.

## Scripts

- `npm run dev` — development server on port 3847
- `npm run build` — production build
- `npm run start` — serve the production build on port 3847
- `npm run lint` — ESLint
- `npm test` — unit tests for keys, errors, templates, image settings, Seedream sizes, and the preview image

## Bring your own key

Visitors can paste a Gemini API key in Settings, with an AtlasCloud key beside it for Seedream. A Gemini key is saved in `localStorage` on their browser and sent with each request in the `x-gemini-api-key` header; the AtlasCloud key uses `x-atlascloud-api-key`.

- If a visitor key is present, the server uses that key and no other.
- A rejected visitor key does not fall back to the server key.
- The server reads the header, calls Gemini, and discards the value. It is not stored and it is not written to logs. Error text is scrubbed before it is returned.
- The key still passes through the server for the duration of the request. Use a key you are willing to send to a server you trust, ideally one with its own quota limit. Do not put the key in a query string.

`REQUIRE_USER_KEY=true` turns off the server-key fallback. A public deployment should set this so strangers cannot spend the owner's quota. Leave it unset for a private deployment where the server key is enough.

`GET /api/config` reports whether a server key is configured and whether a visitor key is required. It does not return the key.

## Deploy on Vercel

1. Push this repo to GitHub.
2. In Vercel, import the repository. The framework preset is Next.js.
3. Add environment variables for Production (and Preview, if you want):
   - `GEMINI_API_KEY` — the key from Google AI Studio. Mark it Sensitive. Do not use a `NEXT_PUBLIC_` name.
   - `REQUIRE_USER_KEY` — set to `true` for a public URL.
4. Deploy. No code change is required for the key; Vercel injects the variable at runtime.

The chat and image routes run on the Node.js runtime and stream with `text/event-stream`. They are not cached.

## Templates

Templates live in the browser under `lumen.templates.v1`. The UI talks to a small repository module (`src/lib/templates/storage.ts`). Swap that module for a database later without rewriting the page.
