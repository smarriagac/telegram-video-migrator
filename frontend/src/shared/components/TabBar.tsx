import type { ReactElement } from "react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/lib/utils";

export interface TabBarItem<T extends string> {
  id: T;
  icon?: LucideIcon;
  iconClassName?: string;
  label: string;
  shortLabel?: string;
  badge?: number;
}

interface TabBarProps<T extends string> {
  tabs: readonly TabBarItem<T>[];
  activeTab: T;
  onChange: (tab: T) => void;
  ariaLabel: string;
  className?: string;
  tabClassName?: string;
}

export function TabBar<T extends string>({ tabs, activeTab, onChange, ariaLabel, className, tabClassName }: TabBarProps<T>): ReactElement {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "flex items-center gap-1 p-0.5 sm:p-1 bg-secondary/60 border border-border rounded-lg shrink-0 overflow-x-auto no-scrollbar w-full sm:w-auto",
        className
      )}
    >
      {tabs.map(({ id, icon: Icon, iconClassName, label, shortLabel, badge }) => {
        const isActive = activeTab === id;
        return (
          <Button
            key={id}
            type="button"
            role="tab"
            aria-selected={isActive}
            variant={isActive ? "default" : "ghost"}
            size="sm"
            onClick={() => onChange(id)}
            className={cn("h-7 px-2.5 sm:px-3 gap-1.5 shrink-0", !isActive && "font-medium", tabClassName)}
          >
            {Icon && <Icon className={cn("w-3.5 h-3.5 shrink-0", iconClassName)} aria-hidden="true" />}
            {shortLabel ? (
              <>
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{shortLabel}</span>
              </>
            ) : (
              <span>{label}</span>
            )}
            {badge !== undefined && badge > 0 && (
              <Badge variant="secondary" className="px-1 py-0 text-[11px] font-mono shrink-0">
                {badge}
              </Badge>
            )}
          </Button>
        );
      })}
    </div>
  );
}
