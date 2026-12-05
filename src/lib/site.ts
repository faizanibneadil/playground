/** Public origin of the deployed site (set per deployment, see package.json). */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://playground.devslix.com"
).replace(/\/$/, "");
