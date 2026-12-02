import "server-only";
import { GoogleGenAI } from "@google/genai";
import { AppError } from "./errors";
import {
  assertAllowedChatModel,
  fallbackModelLabel,
  isChatTextModel,
  type ChatModelOption,
} from "./text-models";

const CACHE_MS = 5 * 60 * 1000;
const cache = new Map<string, { at: number; models: ChatModelOption[] }>();

async function cacheId(apiKey: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(apiKey));
  return Buffer.from(digest).toString("hex");
}

export async function listChatModels(ai: GoogleGenAI, apiKey: string): Promise<ChatModelOption[]> {
  const id = await cacheId(apiKey);
  const cached = cache.get(id);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.models;

  const live: ChatModelOption[] = [];
  const pager = await ai.models.list({ config: { pageSize: 100, queryBase: true } });
  for await (const model of pager) {
    const name = (model.name ?? "").replace(/^models\//, "");
    if (!isChatTextModel(name)) continue;
    const actions = model.supportedActions ?? [];
    const canChat =
      actions.length === 0 ||
      actions.some((action) => action.toLowerCase().replace(/_/g, "").includes("generatecontent"));
    if (!canChat) continue;
    live.push({ id: name, label: model.displayName?.trim() || fallbackModelLabel(name) });
  }

  cache.set(id, { at: Date.now(), models: live });
  return live;
}

export async function resolveChatModel(
  requested: string | undefined,
  defaultModel: string,
  ai: GoogleGenAI | null,
  apiKey = "",
): Promise<string> {
  let liveIds: string[] | null = null;
  const preliminary = requested?.trim() || defaultModel;
  const needsLiveList =
    ai !== null &&
    isChatTextModel(preliminary) &&
    !assertStatic(preliminary);

  if (needsLiveList && ai) {
    try {
      liveIds = (await listChatModels(ai, apiKey)).map((model) => model.id);
    } catch (error) {
      console.error("model list failed", {
        name: error instanceof Error ? error.name : "Error",
      });
      liveIds = [];
    }
  }

  try {
    return assertAllowedChatModel(requested, defaultModel, liveIds);
  } catch (error) {
    const unavailable = error instanceof Error && error.message === "unavailable";
    throw new AppError(
      "bad_request",
      400,
      unavailable
        ? "That model isn't available for this key."
        : "Choose a Gemini text model.",
    );
  }
}

function assertStatic(id: string): boolean {
  try {
    assertAllowedChatModel(id, id, null);
    return true;
  } catch {
    return false;
  }
}
