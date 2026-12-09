export function BookingStatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    PENDING: "bg-amber-100 text-amber-800",
    CONFIRMED: "bg-blue-100 text-blue-800",
    PAID: "bg-emerald-100 text-emerald-800",
    COMPLETED: "bg-teal-100 text-teal-800",
    REJECTED: "bg-red-100 text-red-800",
    CANCELLED: "bg-slate-200 text-slate-600",
    EXPIRED: "bg-slate-200 text-slate-600",
  };
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${colors[status] ?? "bg-slate-100 text-slate-600"}`}
    >
      {status}
    </span>
  );
}
