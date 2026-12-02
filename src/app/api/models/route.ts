import { connection } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { keyFromRequest, mockEnabled, textModel } from "@/lib/gemini/env";
import { listChatModels } from "@/lib/gemini/list-models";
import { FALLBACK_TEXT_MODELS, mergeModelLists } from "@/lib/gemini/text-models";

export async function GET(request: Request) {
  await connection();
  const defaultModel = textModel();

  if (mockEnabled()) {
    return Response.json({
      models: FALLBACK_TEXT_MODELS,
      defaultModel,
      source: "fallback",
    });
  }

  const decision = keyFromRequest(request);
  if (!decision.ok) {
    const fallback = mergeModelLists(null);
    return Response.json({
      models: fallback.models,
      defaultModel,
      source: fallback.source,
    });
  }

  try {
    const live = await listChatModels(new GoogleGenAI({ apiKey: decision.apiKey }), decision.apiKey);
    const merged = mergeModelLists(live);
    return Response.json({
      models: merged.models,
      defaultModel: merged.models.some((model) => model.id === defaultModel)
        ? defaultModel
        : (merged.models[0]?.id ?? defaultModel),
      source: merged.source,
    });
  } catch (error) {
    console.error("model list route failed", {
      name: error instanceof Error ? error.name : "Error",
    });
    return Response.json({
      models: FALLBACK_TEXT_MODELS,
      defaultModel,
      source: "fallback",
    });
  }
}
