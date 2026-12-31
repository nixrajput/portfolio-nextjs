import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** What will appear here, and one action. Never while it loads or after it failed to load. */
export function EmptyState({
  icon: Icon,
  title,
  text,
  children,
}: {
  icon?: LucideIcon;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="none">
      {Icon ? <Icon className="i" aria-hidden /> : null}
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </div>
  );
}
