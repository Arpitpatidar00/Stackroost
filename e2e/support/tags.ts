export const TAG = {
  smoke: '@smoke',
  a11y: '@a11y',
  visual: '@visual',
  perf: '@perf',
  debug: '@debug',
  knownBug: (id: string) => `@known-bug:${id}`,
} as const;
