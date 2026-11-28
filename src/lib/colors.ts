export const categoryColors = ["red", "orange", "yellow", "green", "cyan", "blue", "purple", "slate"] as const;
export type CategoryColor = (typeof categoryColors)[number];

export const kindLabels = {
  shop: "Shop order",
  external: "External purchase",
  grant: "Grant",
  shipping: "Shipping",
  other: "Other",
} as const;

export const statusLabels = {
  planned: "Planned",
  committed: "Committed",
  paid: "Paid",
  cancelled: "Cancelled",
} as const;

export const repeatLabels = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
} as const;

export const repeatPer = {
  daily: "day",
  weekly: "wk",
  monthly: "mo",
  yearly: "yr",
} as const;
