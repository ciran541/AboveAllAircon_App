import { cn } from "./cn";

// Soft, warm tints; a person always gets the same one.
const TINTS = [
  "bg-[#fde8d7] text-[#9a4a12]",
  "bg-[#e3efe2] text-[#2f6b2c]",
  "bg-[#e4ecfb] text-[#2848a0]",
  "bg-[#f6e4ef] text-[#8a2f63]",
  "bg-[#efe8d8] text-[#6f5a25]",
  "bg-[#e2f0f1] text-[#23656b]",
];

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function tintFor(name: string): string {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[hash % TINTS.length];
}

export function Avatar({ name, size = "md", className }: { name: string; size?: "sm" | "md"; className?: string }) {
  return (
    <span
      title={name}
      aria-hidden="true"
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full font-semibold",
        size === "sm" ? "size-6 text-[10px]" : "size-8 text-xs",
        tintFor(name),
        className
      )}
    >
      {initialsOf(name)}
    </span>
  );
}
