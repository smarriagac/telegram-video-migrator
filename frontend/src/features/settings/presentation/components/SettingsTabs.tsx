import React from "react";
import { Activity, Bell, Database, KeyRound, Stethoscope, Users, type LucideIcon } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/lib/utils";

export type SettingsTabId =
  | "credentials"
  | "users"
  | "alerts"
  | "backups"
  | "governor"
  | "doctor"
  | "observability";

interface TabDef {
  id: SettingsTabId;
  icon: LucideIcon;
  iconClassName?: string;
  label: string;
  shortLabel: string;
}

const TABS: TabDef[] = [
  { id: "credentials", icon: KeyRound, label: "Credenciales Telegram", shortLabel: "Credenciales" },
  { id: "users", icon: Users, label: "Gestión de Usuarios (RBAC)", shortLabel: "Usuarios" },
  { id: "alerts", icon: Bell, label: "Alertas MTProto", shortLabel: "Alertas" },
  { id: "backups", icon: Database, label: "Copias de Seguridad (DR)", shortLabel: "Backups" },
  { id: "governor", icon: Activity, label: "Gobernador de Tasa (AIMD)", shortLabel: "Gobernador" },
  { id: "doctor", icon: Stethoscope, label: "Doctor del Sistema", shortLabel: "Doctor" },
  {
    id: "observability",
    icon: Activity,
    iconClassName: "text-orange-400",
    label: "Observabilidad (Prometheus)",
    shortLabel: "Métricas",
  },
];

interface SettingsTabsProps {
  activeTab: SettingsTabId;
  onChange: (tab: SettingsTabId) => void;
}

export const SettingsTabs: React.FC<SettingsTabsProps> = ({ activeTab, onChange }) => (
  <div
    role="tablist"
    aria-label="Secciones de configuración"
    className="flex items-center gap-1 p-0.5 sm:p-1 bg-secondary/60 border border-border rounded-lg shrink-0 overflow-x-auto no-scrollbar w-full sm:w-auto"
  >
    {TABS.map(({ id, icon: Icon, iconClassName, label, shortLabel }) => {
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
          className={cn("h-7 px-2.5 sm:px-3 gap-1.5 shrink-0", !isActive && "font-medium")}
        >
          <Icon className={cn("w-3.5 h-3.5 shrink-0", iconClassName)} aria-hidden="true" />
          <span className="hidden sm:inline">{label}</span>
          <span className="sm:hidden">{shortLabel}</span>
        </Button>
      );
    })}
  </div>
);
