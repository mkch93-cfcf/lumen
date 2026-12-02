import { deflateSync } from "node:zlib";
import type { ChatEvent } from "./events";

export function mockEnabledFrom(env: { NODE_ENV?: string; GEMINI_MOCK?: string }): boolean {
  return env.NODE_ENV !== "production" && env.GEMINI_MOCK === "true";
}

function crc32(data: Uint8Array): number {
  let crc = ~0;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return ~crc >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

/** A small abstract PNG so local preview mode can show a real image. */
export function renderPreviewPng(width: number, height: number, variant: number): string {
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);

  for (let y = 0; y < height; y += 1) {
    const row = y * stride;
    raw[row] = 0;
    const ny = y / height;
    for (let x = 0; x < width; x += 1) {
      const nx = x / width;
      const dx = nx - 0.5;
      const dy = ny - 0.46;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const disk = Math.max(0, 1 - dist * 2.15);
      const wave = 0.5 + 0.5 * Math.sin((nx + variant * 0.21) * 8 + ny * 5);
      const mix = Math.min(1, disk * 0.82 + wave * 0.18);
      const copperR = Math.min(255, 168 + variant * 18);
      const i = row + 1 + x * 3;
      raw[i] = Math.round(243 * (1 - mix) + copperR * mix);
      raw[i + 1] = Math.round(236 * (1 - mix) + (78 + variant * 8) * mix);
      raw[i + 2] = Math.round(226 * (1 - mix) + 46 * mix * 0.45);
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;

  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return png.toString("base64");
}

const IMAGE_INTENT =
  /\b(draw|sketch|illustrat\w*|paint|render|poster|logo|picture of|image of|photo of|generate an image|make an image)\b/i;

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function mockChat(
  messages: { text: string }[],
  emit: (event: ChatEvent) => void,
  model = "gemini-4-hydrogen",
  googleSearch = false,
): Promise<void> {
  const last = messages[messages.length - 1]?.text ?? "";
  const wantsImage = IMAGE_INTENT.test(last);
  const reply = wantsImage
    ? `Here is a sketch for that.\n\nI used the note you wrote as the picture prompt.`
    : `This is a local preview, with Gemini mocked (${model}).\n\nYou wrote: ${last}`;

  const tokens = reply.split(/(\s+)/);
  for (const token of tokens) {
    emit({ type: "text", text: token });
    await delay(8);
  }

  if (wantsImage) {
    const prompt = last.trim();
    emit({ type: "image_status", prompt });
    await delay(120);
    emit({
      type: "image",
      mimeType: "image/png",
      data: renderPreviewPng(640, 480, 1),
      prompt,
    });
  }
  if (googleSearch) {
    emit({
      type: "grounding",
      sources: [{ title: "Studio notes", uri: "https://example.com/grounding-source", kind: "web" }],
      queries: ["mock grounding query"],
    });
  }
}

export function mockImages(
  prompts: string[],
  options: { googleSearch?: boolean; imageSearch?: boolean; references?: number } = {},
) {
  return prompts.map((prompt, index) => ({
    mimeType: "image/png",
    data: renderPreviewPng(640, 480, index + 1),
    prompt,
    sources:
      options.googleSearch || options.imageSearch
        ? [
            {
              title: options.imageSearch ? "Reference look" : "Studio notes",
              uri: "https://example.com/grounding-source",
              kind: options.imageSearch ? "image" : "web",
            },
          ]
        : [],
    queries: options.googleSearch || options.imageSearch ? ["mock grounding query"] : [],
    references: options.references ?? 0,
  }));
}
