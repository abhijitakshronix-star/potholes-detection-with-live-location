import { clsx } from "clsx";

import { statusClasses } from "../utils/status";


interface StatusBadgeProps {
  status: string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span className={clsx("inline-flex rounded-full border px-3 py-1 text-xs font-semibold", statusClasses(status))}>
      {status}
    </span>
  );
}
