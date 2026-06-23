export function severityColor(severity: string): string {
  switch (severity.toLowerCase()) {
    case "high":
      return "#ef4444";
    case "medium":
      return "#f59e0b";
    default:
      return "#2f9e61";
  }
}

export function statusClasses(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
    case "ready":
    case "connected":
    case "simulation ready":
    case "repaired":
    case "closed":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "processing":
    case "assigned":
    case "in progress":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "verified":
    case "pending":
    case "fallback active":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "failed":
    case "not connected":
    case "check":
    case "check setup":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-slate-50 text-slate-600 border-slate-200";
  }
}

export function priorityClasses(priority: string): string {
  switch (priority.toLowerCase()) {
    case "urgent":
      return "text-rose-600";
    case "high":
      return "text-orange-600";
    case "medium":
      return "text-amber-600";
    default:
      return "text-emerald-600";
  }
}
