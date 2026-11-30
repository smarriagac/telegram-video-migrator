import React from "react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ icon: Icon, title, description, action, className }) => (
  <div
    role="status"
    className={cn(
      "p-8 text-center bg-secondary/30 rounded-lg border border-border flex flex-col items-center justify-center gap-2",
      className
    )}
  >
    <Icon className="w-8 h-8 text-muted-foreground/60 stroke-1" aria-hidden="true" />
    <p className="text-sm font-medium text-foreground">{title}</p>
    {description && <p className="text-xs text-muted-foreground max-w-sm">{description}</p>}
    {action && (
      <Button type="button" size="sm" variant="outline" className="mt-2" onClick={action.onClick}>
        {action.label}
      </Button>
    )}
  </div>
);
