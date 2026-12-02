/** Built-in reference faces. Add or remove a file here and in public/headshots/. */
export const HEADSHOTS = [
  { id: "headshot-01", file: "headshot-01.jpg" },
  { id: "headshot-02", file: "headshot-02.jpg" },
  { id: "headshot-03", file: "headshot-03.jpg" },
  { id: "headshot-04", file: "headshot-04.jpg" },
  { id: "headshot-05", file: "headshot-05.jpg" },
  { id: "headshot-06", file: "headshot-06.jpg" },
  { id: "headshot-07", file: "headshot-07.jpg" },
  { id: "headshot-08", file: "headshot-08.jpg" },
  { id: "headshot-09", file: "headshot-09.jpg" },
  { id: "headshot-10", file: "headshot-10.jpg" },
  { id: "headshot-11", file: "headshot-11.jpg" },
  { id: "headshot-12", file: "headshot-12.jpg" },
  { id: "headshot-13", file: "headshot-13.jpg" },
  { id: "headshot-14", file: "headshot-14.jpg" },
  { id: "headshot-15", file: "headshot-15.jpg" },
  { id: "headshot-16", file: "headshot-16.jpg" },
  { id: "headshot-17", file: "headshot-17.jpg" },
  { id: "headshot-18", file: "headshot-18.jpg" },
  { id: "headshot-19", file: "headshot-19.jpg" },
  { id: "headshot-20", file: "headshot-20.jpg" },
] as const;

export function headshotSrc(file: string): string {
  return `/headshots/${file}`;
}
