import { getStatusToken } from "@/lib/status";

export function StatusPill({ status, small }: { status: string; small?: boolean }) {
  const token = getStatusToken(status);
  return (
    <span
      className={`inline-flex items-center rounded-full font-medium ${
        small ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-xs"
      } ${token.strikethrough ? "line-through" : ""}`}
      style={{ background: token.bg, color: token.fg }}
    >
      {token.label}
    </span>
  );
}
