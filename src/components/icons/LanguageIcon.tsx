import {
  type SimpleIcon,
  siC,
  siCplusplus,
  siCss,
  siDart,
  siDotnet,
  siGnubash,
  siGo,
  siHtml5,
  siJavascript,
  siKotlin,
  siOpenjdk,
  siPhp,
  siPython,
  siReact,
  siRuby,
  siRust,
  siSqlite,
  siSwift,
  siTypescript,
} from "simple-icons";
import { cn } from "@/lib/utils";

// Only the icons we use are imported, so the rest of simple-icons is tree-shaken.
const ICONS: Record<string, SimpleIcon> = {
  C: siC,
  Cplusplus: siCplusplus,
  Css: siCss,
  Dart: siDart,
  Dotnet: siDotnet,
  Gnubash: siGnubash,
  Go: siGo,
  Html5: siHtml5,
  Javascript: siJavascript,
  Kotlin: siKotlin,
  Openjdk: siOpenjdk,
  Php: siPhp,
  Python: siPython,
  React: siReact,
  Ruby: siRuby,
  Rust: siRust,
  Sqlite: siSqlite,
  Swift: siSwift,
  Typescript: siTypescript,
};

// Brand colours that are near-black are swapped for currentColor so they stay
// visible in dark mode.
function isTooDark(hex: string) {
  const n = Number.parseInt(hex, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 60;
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
