import { extendTailwindMerge } from "tailwind-merge";

/**
 * Joins class names and lets later classes win over earlier ones in the same
 * group: cn("h-10 w-full", "h-9 w-auto") → "h-9 w-auto".
 *
 * Without the merge, a component's default and the className passed to it
 * both end up on the element and Tailwind's stylesheet order decides, which
 * is how the jobs filter selects stayed full-width despite "w-auto".
 *
 * The custom theme names (app/globals.css @theme) are registered so that
 * e.g. text-ink is treated as a colour, not a font size.
 */
const merge = extendTailwindMerge({
  extend: {
    theme: {
      color: [
        "canvas", "surface", "surface-muted", "line", "line-strong",
        "ink", "ink-soft", "ink-muted",
        "brand", "brand-hover", "brand-soft",
        "good", "good-soft", "warn", "warn-soft", "bad", "bad-soft",
      ],
      shadow: ["card", "lift"],
    },
  },
});

export function cn(...classes: (string | false | null | undefined)[]): string {
  return merge(classes.filter(Boolean).join(" "));
}
