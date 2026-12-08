export const PACING: { value: string; label: string }[] = [
  { value: "0", label: "Inmediato (2s)" },
  { value: "60", label: "Goteo 1 min" },
  { value: "300", label: "Goteo 5 min" },
  { value: "900", label: "Goteo 15 min" },
  { value: "1800", label: "Goteo 30 min" },
];

export const pacingLabel = (seconds: number) => PACING.find((p) => p.value === String(seconds))?.label ?? `${seconds}s`;
