"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Square } from "lucide-react";
import { ErrorNote } from "@/components/error-note";
import { ImageCard } from "@/components/image-card";
import { MarkdownMessage } from "@/components/markdown-message";
import { ReferenceImages, type LocalReference } from "@/components/reference-images";
import { ImageControls, Toggle } from "@/components/image-controls";
import { GroundingSources } from "@/components/grounding-sources";
import { useApi } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { textModelSupportsGoogleSearch } from "@/lib/gemini/image-capabilities";
import type { ChatEvent, GroundingSource } from "@/lib/gemini/events";
import {
  useChatGoogleSearch,
  useImageSettings,
  writeChatGoogleSearch,
  writeImageSettings,
} from "@/lib/image-settings-store";
import { DEFAULT_TEXT_MODEL } from "@/lib/gemini/models";
import {
  FALLBACK_TEXT_MODELS,
  type ChatModelOption,
} from "@/lib/gemini/text-models";
import { takeSseEvents } from "@/lib/sse";

const CHAT_MODEL_KEY = "lumen.chatModel";

type TextPart = { type: "text"; text: string };
type ReferencePart = {
  type: "reference";
  mimeType: LocalReference["mimeType"];
  data: string;
  name: string;
};
type ImagePart = {
  type: "image";
  mimeType: string;
  data: string;
  prompt: string;
  sources?: GroundingSource[];
};
type NotePart = { type: "note"; tone: "status" | "error"; text: string };
type SourcesPart = { type: "sources"; sources: GroundingSource[] };
type ChatPart = TextPart | ReferencePart | ImagePart | NotePart | SourcesPart;

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  parts: ChatPart[];
};

const SUGGESTIONS = [
  "Explain a raku firing in a few sentences.",
  "Draw a small ceramic fox asleep in a patch of moonlight.",
  "Make a poster for a night market called Harbor & Rye.",
];

function reduceParts(parts: ChatPart[], event: ChatEvent): ChatPart[] {
  const withoutStatus = parts.filter((part) => !(part.type === "note" && part.tone === "status"));
  if (event.type === "text") {
    const last = withoutStatus[withoutStatus.length - 1];
    if (last?.type === "text") {
      return [...withoutStatus.slice(0, -1), { type: "text", text: last.text + event.text }];
    }
    return [...withoutStatus, { type: "text", text: event.text }];
  }
  if (event.type === "image_status") {
    return [...withoutStatus, { type: "note", tone: "status", text: "Painting…" }];
  }
  if (event.type === "image") {
    return [
      ...withoutStatus,
      {
        type: "image",
        mimeType: event.mimeType,
        data: event.data,
        prompt: event.prompt,
        sources: event.sources,
      },
    ];
  }
  if (event.type === "grounding") {
    return [...withoutStatus, { type: "sources", sources: event.sources }];
  }
  if (event.type === "image_error") {
    return [...withoutStatus, { type: "note", tone: "error", text: event.message }];
  }
  return withoutStatus;
}

function serialize(message: ChatMessage): { role: "user" | "model"; text: string } | null {
  const text = message.parts
    .map((part) => {
      if (part.type === "text") return part.text;
      if (part.type === "image") return `[Image generated: ${part.prompt}]`;
      return "";
    })
    .filter(Boolean)
    .join("\n\n")
    .trim();
  if (!text) return null;
  return { role: message.role === "assistant" ? "model" : "user", text };
}

export function ChatPanel() {
  const api = useApi();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [references, setReferences] = useState<LocalReference[]>([]);
  const [modelId, setModelId] = useState(DEFAULT_TEXT_MODEL);
  const [modelOptions, setModelOptions] = useState<ChatModelOption[]>(FALLBACK_TEXT_MODELS);
  const settings = useImageSettings();
  const chatSearch = useChatGoogleSearch();
  const searchAllowed = textModelSupportsGoogleSearch(modelId);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const saved = window.localStorage.getItem(CHAT_MODEL_KEY);
    api("/api/models")
      .then((response) => response.json())
      .then((data: { models?: ChatModelOption[]; defaultModel?: string }) => {
        if (cancelled) return;
        const options = data.models?.length ? data.models : FALLBACK_TEXT_MODELS;
        const preferred =
          saved && options.some((model) => model.id === saved)
            ? saved
            : (data.defaultModel ?? DEFAULT_TEXT_MODEL);
        const next = options.some((model) => model.id === preferred)
          ? preferred
          : (options[0]?.id ?? DEFAULT_TEXT_MODEL);
        setModelOptions(options);
        setModelId(next);
        window.localStorage.setItem(CHAT_MODEL_KEY, next);
      })
      .catch(() => {
        if (!cancelled && saved && FALLBACK_TEXT_MODELS.some((model) => model.id === saved)) {
          setModelId(saved);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, streaming]);

  async function send(text: string) {
    const trimmed = text.trim();
    if ((!trimmed && references.length === 0) || streaming) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      parts: [
        ...references.map((image) => ({
          type: "reference" as const,
          mimeType: image.mimeType,
          data: image.data,
          name: image.name,
        })),
        { type: "text" as const, text: trimmed || "Use the attached reference images." },
      ],
    };
    const assistantId = crypto.randomUUID();
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      parts: [{ type: "note", tone: "status", text: "Thinking…" }],
    };

    const history = [...messages, userMessage]
      .map(serialize)
      .filter((message): message is { role: "user" | "model"; text: string } => message !== null)
      .slice(-30);
    const attached = references.map(({ mimeType, data }) => ({ mimeType, data }));
    if (attached.length > 0) {
      const latest = history[history.length - 1];
      if (latest && latest.role === "user") {
        Object.assign(latest, { images: attached });
      }
    }

    setMessages((current) => [...current, userMessage, assistantMessage]);
    setDraft("");
    setReferences([]);
    setError("");
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await api("/api/chat", {
        method: "POST",
        body: JSON.stringify({
          messages: history,
          model: modelId,
          googleSearch: searchAllowed && chatSearch,
          imageModel: settings.model,
          imageSize: settings.size,
          thinkingLevel: settings.thinking,
          imageGoogleSearch: settings.googleSearch,
          imageImageSearch: settings.imageSearch,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error("The chat request failed before it could start.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let failed = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parsed = takeSseEvents(buffer);
        buffer = parsed.rest;
        for (const event of parsed.events) {
          if (!isChatEvent(event)) continue;
          if (event.type === "error") {
            failed = true;
            setError(event.message);
            continue;
          }
          if (event.type === "done") continue;
          setMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? { ...message, parts: reduceParts(message.parts, event) }
                : message,
            ),
          );
        }
      }

      setMessages((current) =>
        current.flatMap((message) => {
          if (message.id !== assistantId) return [message];
          const parts = message.parts.filter(
            (part) => !(part.type === "note" && part.tone === "status"),
          );
          if (parts.length === 0) return [];
          return [{ ...message, parts }];
        }),
      );
      if (failed) {
        setMessages((current) => current.filter((message) => message.id !== assistantId || message.parts.length > 0));
      }
    } catch (caught) {
      if (caught instanceof Error && caught.name === "AbortError") {
        setMessages((current) =>
          current.flatMap((message) => {
            if (message.id !== assistantId) return [message];
            const parts = message.parts.filter(
              (part) => !(part.type === "note" && part.tone === "status"),
            );
            return parts.length === 0 ? [] : [{ ...message, parts }];
          }),
        );
      } else {
        setError(caught instanceof Error ? caught.message : "The chat request failed.");
        setMessages((current) =>
          current.filter((message) => {
            if (message.id !== assistantId) return true;
            return message.parts.some((part) => part.type !== "note" || part.tone !== "status");
          }),
        );
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-border/80 px-4 py-2 md:px-6">
        <label htmlFor="chat-model" className="text-xs text-muted-foreground">
          Model
        </label>
        <select
          id="chat-model"
          value={modelId}
          onChange={(event) => {
            const next = event.target.value;
            setModelId(next);
            window.localStorage.setItem(CHAT_MODEL_KEY, next);
          }}
          className="h-8 max-w-[16rem] rounded-full border border-border bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {modelOptions.map((model) => (
            <option key={model.id} value={model.id}>
              {model.label}
            </option>
          ))}
        </select>
        <Toggle
          label="Google Search"
          checked={chatSearch}
          disabled={!searchAllowed}
          hint={searchAllowed ? "Ground the chat reply with Google Search" : "Not supported by this chat model"}
          onChange={writeChatGoogleSearch}
        />
      </div>
      <div className="border-b border-border/80 px-4 py-3 md:px-6">
        <ImageControls settings={settings} onChange={(patch) => writeImageSettings({ ...settings, ...patch })} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-6">
        {messages.length === 0 ? (
          <div className="flex min-h-full flex-col justify-center py-8">
            <p className="font-heading text-4xl tracking-tight text-balance sm:text-5xl">
              Ask in words. Ask for a picture.
            </p>
            <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground">
              Lumen keeps a conversation with Gemini. When you ask for an image, it paints one
              into the thread.
            </p>
            <div className="mt-6 flex flex-col gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => void send(suggestion)}
                  className="rounded-2xl border border-border bg-card px-4 py-3 text-left text-sm hover:bg-muted"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol className="space-y-6">
            {messages.map((message) => (
              <li key={message.id} className={message.role === "user" ? "flex justify-end" : ""}>
                {message.role === "user" ? (
                  <div className="max-w-[85%] space-y-2 rounded-2xl bg-primary px-4 py-2.5 text-sm text-primary-foreground">
                    {message.parts.some((part) => part.type === "reference") ? (
                      <ul className="flex flex-wrap gap-2">
                        {message.parts.map((part, index) =>
                          part.type === "reference" ? (
                            <li key={index}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                alt={`Image ${index + 1}`}
                                src={`data:${part.mimeType};base64,${part.data}`}
                                className="h-16 w-16 rounded-lg object-cover"
                              />
                            </li>
                          ) : null,
                        )}
                      </ul>
                    ) : null}
                    {message.parts.map((part, index) =>
                      part.type === "text" ? <p key={index}>{part.text}</p> : null,
                    )}
                  </div>
                ) : (
                  <div className="max-w-full space-y-3">
                    <p className="font-heading text-sm text-muted-foreground">Lumen</p>
                    {message.parts.map((part, index) => {
                      if (part.type === "text") return <MarkdownMessage key={index} text={part.text} />;
                      if (part.type === "image") {
                        return <ImageCard key={index} image={part} index={index} compact />;
                      }
                      if (part.type === "sources") {
                        return <GroundingSources key={index} sources={part.sources} />;
                      }
                      if (part.type === "note" && part.tone === "error") {
                        return <ErrorNote key={index} message={part.text} />;
                      }
                      if (part.type !== "note") return null;
                      return (
                        <p key={index} className="text-sm text-muted-foreground" aria-live="polite">
                          <span className="mr-2 inline-block size-1.5 animate-pulse rounded-full bg-primary align-middle" />
                          {part.text}
                        </p>
                      );
                    })}
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        className="border-t border-border/80 bg-background/90 px-4 py-3 md:px-6"
        onSubmit={(event) => {
          event.preventDefault();
          void send(draft);
        }}
      >
        {error ? (
          <div className="mb-3">
            <ErrorNote message={error} />
          </div>
        ) : null}
        <ReferenceImages images={references} onChange={setReferences}>
          <div className="flex items-end gap-2">
            <label htmlFor="chat-message" className="sr-only">
              Message
            </label>
            <Textarea
              id="chat-message"
              value={draft}
              placeholder="Ask a question, or ask for an image"
              rows={1}
              className="max-h-40 min-h-11 flex-1 bg-card"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send(draft);
                }
              }}
            />
            {streaming ? (
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                aria-label="Stop"
                onClick={() => abortRef.current?.abort()}
              >
                <Square />
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon-lg"
                aria-label="Send"
                disabled={!draft.trim() && references.length === 0}
              >
                <ArrowUp />
              </Button>
            )}
          </div>
        </ReferenceImages>
        {messages.length > 0 ? (
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              className="text-xs text-muted-foreground underline-offset-2 hover:underline"
              onClick={() => {
                abortRef.current?.abort();
                setMessages([]);
                setError("");
              }}
            >
              Clear conversation
            </button>
          </div>
        ) : null}
      </form>
    </div>
  );
}

function isChatEvent(value: unknown): value is ChatEvent {
  if (typeof value !== "object" || value === null || !("type" in value)) return false;
  const type = (value as { type: unknown }).type;
  return (
    type === "text" ||
    type === "image_status" ||
    type === "image" ||
    type === "grounding" ||
    type === "image_error" ||
    type === "error" ||
    type === "done"
  );
}
