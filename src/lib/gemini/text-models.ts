import { DEFAULT_TEXT_MODEL } from "./models";

export type ChatModelOption = {
  id: string;
  label: string;
};

/**
 * Text models from the Gemini models guide
 * (https://ai.google.dev/gemini-api/docs/models). Image, live, speech, and
 * embedding models are omitted on purpose: chat uses a text model plus a
 * separate image tool.
 */
export const FALLBACK_TEXT_MODELS: ChatModelOption[] = [
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen" },
  { id: "gemini-4-carbon", label: "Gemini 4 Carbon" },
  { id: "gemini-4-neon", label: "Gemini 4 Neon" },
  { id: "gemini-4-argon", label: "Gemini 4 Argon" },
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" },
  { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite" },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite" },
  { id: "gemini-3.1-pro-preview", label: "Gemini 3.1 Pro" },
  { id: "gemini-3-flash-preview", label: "Gemini 3 Flash" },
  { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite" },
];

const MODEL_ID = /^gemini-[a-z0-9]+(?:[.-][a-z0-9]+)*$/;
const NOT_CHAT =
  /(image|live|tts|transcribe|embed|robot|omni|audio|vision|aqa|computer|research|banana)/;

export function isChatTextModel(id: string): boolean {
  return MODEL_ID.test(id) && !NOT_CHAT.test(id);
}

export function fallbackModelLabel(id: string): string {
  return FALLBACK_TEXT_MODELS.find((model) => model.id === id)?.label ?? id;
}

export function mergeModelLists(live: ChatModelOption[] | null): {
  models: ChatModelOption[];
  source: "api" | "fallback";
} {
  if (!live || live.length === 0) {
    return { models: FALLBACK_TEXT_MODELS, source: "fallback" };
  }

  const remaining = new Map(live.map((model) => [model.id, model]));
  const ordered: ChatModelOption[] = [];
  for (const model of FALLBACK_TEXT_MODELS) {
    const found = remaining.get(model.id);
    if (!found) continue;
    ordered.push({ id: model.id, label: found.label || model.label });
    remaining.delete(model.id);
  }

  const extras = [...remaining.values()].sort((a, b) => a.label.localeCompare(b.label));
  const models = [...ordered, ...extras];
  return { models: models.length > 0 ? models : FALLBACK_TEXT_MODELS, source: "api" };
}

/**
 * A requested id is allowed when it is a chat text model and either sits in
 * the static fallback list or was returned by the live models list.
 */
export function assertAllowedChatModel(
  requested: string | undefined,
  defaultModel: string,
  liveIds: readonly string[] | null,
): string {
  const wanted = requested?.trim() || defaultModel || DEFAULT_TEXT_MODEL;
  if (!isChatTextModel(wanted)) {
    throw new Error("invalid");
  }
  if (FALLBACK_TEXT_MODELS.some((model) => model.id === wanted)) return wanted;
  if (liveIds?.includes(wanted)) return wanted;
  throw new Error("unavailable");
}
