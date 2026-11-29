import React from "react";
import { Activity, Bell, Database, KeyRound, Stethoscope, Users } from "lucide-react";
import { TabBar, type TabBarItem } from "@/shared/components/TabBar";

export type SettingsTabId =
  | "credentials"
  | "users"
  | "alerts"
  | "backups"
  | "governor"
  | "doctor"
  | "observability";

const TABS: TabBarItem<SettingsTabId>[] = [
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
  <TabBar tabs={TABS} activeTab={activeTab} onChange={onChange} ariaLabel="Secciones de configuración" />
);
