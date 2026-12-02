/** How long a program may run before it is stopped, per runtime. Shown in
 * the Output panel, so it lives apart from the (lazily loaded) runtimes. */
export const TIME_LIMITS_MS = {
  script: 15000,
  python: 60000,
  sql: 15000,
} as const;
