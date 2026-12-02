export type GroundingSource = {
  title: string;
  uri: string;
  kind: "web" | "image";
};

export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "image_status"; prompt: string }
  | {
      type: "image";
      mimeType: string;
      data: string;
      prompt: string;
      sources?: GroundingSource[];
    }
  | { type: "grounding"; sources: GroundingSource[]; queries: string[] }
  | { type: "image_error"; message: string; prompt?: string }
  | { type: "error"; code: string; message: string }
  | { type: "done" };

export type GeneratedImage = {
  mimeType: string;
  data: string;
  prompt: string;
};
