import React from "react";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/lib/utils";

interface OptionCardProps extends Omit<React.ComponentProps<typeof Button>, "variant" | "size"> {
  selected?: boolean;
  selectedClassName?: string;
}

const IDLE = "border-border bg-secondary/30 text-muted-foreground hover:bg-secondary/50";
const SELECTED = "border-primary bg-primary/10 text-foreground hover:bg-primary/10";

export const OptionCard = React.forwardRef<HTMLButtonElement, OptionCardProps>(
  ({ selected, selectedClassName, className, children, ...props }, ref) => (
    <Button
      ref={ref}
      type="button"
      variant="ghost"
      aria-pressed={selected}
      className={cn(
        "h-auto w-full whitespace-normal justify-start items-start text-left flex-col gap-0.5 rounded-lg border p-2",
        selected ? selectedClassName ?? SELECTED : IDLE,
        className
      )}
      {...props}
    >
      {children}
    </Button>
  )
);
OptionCard.displayName = "OptionCard";
