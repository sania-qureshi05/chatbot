import type { ReactNode } from "react";

/** Per-page header (title + optional subtitle + right-aligned actions), matching
 * rms-demo.jsx's PageHead — used inside each page's own content rather than a fixed
 * global navbar, per the demo's actual UX (the sidebar already carries restaurant/user
 * identity, so a second persistent top bar would be redundant). */
export function PageHeader({
  title,
  sub,
  right,
}: {
  title: string;
  sub?: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-5 flex items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        {sub && <p className="mt-0.5 text-sm text-muted-foreground">{sub}</p>}
      </div>
      {right && <div className="flex flex-wrap justify-end gap-2">{right}</div>}
    </div>
  );
}
