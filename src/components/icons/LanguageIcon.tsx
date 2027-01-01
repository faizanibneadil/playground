import {
  type SimpleIcon,
  siAstro,
  siBun,
  siCss,
  siDjango,
  siExpress,
  siFastapi,
  siFlask,
  siHtml5,
  siJavascript,
  siMongodb,
  siNestjs,
  siNextdotjs,
  siPostgresql,
  siPython,
  siReact,
  siSolid,
  siSqlite,
  siSvelte,
  siTailwindcss,
  siTypescript,
  siVuedotjs,
} from "simple-icons";
import { cn } from "@/lib/utils";

// Only the icons we use are imported, so the rest of simple-icons is tree-shaken.
const ICONS: Record<string, SimpleIcon> = {
  Astro: siAstro,
  Bun: siBun,
  Css: siCss,
  Django: siDjango,
  Express: siExpress,
  Fastapi: siFastapi,
  Flask: siFlask,
  Html5: siHtml5,
  Javascript: siJavascript,
  Mongodb: siMongodb,
  Nestjs: siNestjs,
  Nextdotjs: siNextdotjs,
  Postgresql: siPostgresql,
  Python: siPython,
  React: siReact,
  Solid: siSolid,
  Sqlite: siSqlite,
  Svelte: siSvelte,
  Tailwindcss: siTailwindcss,
  Typescript: siTypescript,
  Vuedotjs: siVuedotjs,
};

// Brand colours that are near-black are swapped for currentColor so they stay
// visible in dark mode.
function isTooDark(hex: string) {
  const n = Number.parseInt(hex, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 75;
}

export function LanguageIcon({
  icon,
  monogram,
  color,
  className,
}: {
  icon: string;
  monogram: string;
  color: string;
  className?: string;
}) {
  const si = ICONS[icon];
  if (si) {
    return (
      <svg
        viewBox="0 0 24 24"
        role="img"
        aria-hidden
        className={cn("size-4 shrink-0", className)}
        fill={isTooDark(si.hex) ? "currentColor" : `#${si.hex}`}
      >
        <path d={si.path} />
      </svg>
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-4 shrink-0 items-center justify-center font-mono text-[8px] leading-none font-bold",
        className,
      )}
      style={{ color }}
    >
      {monogram}
    </span>
  );
}
