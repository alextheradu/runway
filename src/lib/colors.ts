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
