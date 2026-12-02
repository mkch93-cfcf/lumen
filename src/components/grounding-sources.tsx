import type { GroundingSource } from "@/lib/gemini/events";

export function GroundingSources({ sources }: { sources: GroundingSource[] }) {
  if (sources.length === 0) return null;
  return (
    <div className="space-y-1 text-xs">
      <p className="font-medium text-muted-foreground">Sources</p>
      <ul className="space-y-1">
        {sources.map((source) => (
          <li key={`${source.kind}-${source.uri}`}>
            <a className="underline underline-offset-2" href={source.uri} target="_blank" rel="noreferrer">
              {source.title}
            </a>
            <span className="ml-2 text-muted-foreground">{source.kind === "image" ? "image search" : "web"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
