/** Range choices for the dashboard's sales metrics, in days. */
export const DASHBOARD_RANGES = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 180, label: "6 months" },
  { days: 365, label: "1 year" },
] as const;
export const DEFAULT_DASHBOARD_RANGE = 30;
