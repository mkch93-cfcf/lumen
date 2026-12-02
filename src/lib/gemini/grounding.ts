import type { GenerateContentResponse, Tool } from "@google/genai";
import type { GroundingSource } from "./events";

export type { GroundingSource };

export type GroundingInfo = {
  sources: GroundingSource[];
  queries: string[];
};

/** `tools: [{ googleSearch }]` as defined by `@google/genai`. */
export function googleSearchTool(options: { web: boolean; image: boolean }): Tool {
  if (options.image) {
    return {
      googleSearch: {
        searchTypes: {
          ...(options.web ? { webSearch: {} } : {}),
          imageSearch: {},
        },
      },
    };
  }
  return { googleSearch: {} };
}

export function readGrounding(response: GenerateContentResponse | undefined): GroundingInfo {
  const metadata = response?.candidates?.[0]?.groundingMetadata;
  if (!metadata) return { sources: [], queries: [] };
  const sources: GroundingSource[] = [];
  for (const chunk of metadata.groundingChunks ?? []) {
    if (chunk.web?.uri) {
      sources.push({
        title: chunk.web.title?.trim() || chunk.web.uri,
        uri: chunk.web.uri,
        kind: "web",
      });
    }
    if (chunk.image?.sourceUri || chunk.image?.imageUri) {
      const uri = chunk.image.sourceUri || chunk.image.imageUri || "";
      sources.push({
        title: chunk.image.title?.trim() || uri,
        uri,
        kind: "image",
      });
    }
  }
  const queries = [
    ...(metadata.webSearchQueries ?? []),
    ...(metadata.imageSearchQueries ?? []),
  ].filter((query): query is string => Boolean(query));
  return { sources, queries };
}
