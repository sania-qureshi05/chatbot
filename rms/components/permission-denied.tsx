import { Lock } from "lucide-react";

/** The "you don't have access to this" state 07-ui-ux-system.md's Universal Page
 * States calls for — never a raw 403 or a blank page, for a role that can reach a
 * URL (e.g. a shared link, browser back button) but isn't allowed to act on it. */
export function PermissionDenied({
  message = "You don't have access to this page.",
}: {
  message?: string;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <Lock className="h-8 w-8 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  );
}
