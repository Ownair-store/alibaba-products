import type { Product } from "./types";

export const STATUS: Record<string, { label: string; cls: string }> = {
  open: { label: "Not found in India", cls: "s-open" },
  part: { label: "Partly available", cls: "s-part" },
  crowd: { label: "Crowded", cls: "s-crowd" },
  taken: { label: "Already in India", cls: "s-taken" },
  unk: { label: "Not checked yet", cls: "s-unk" },
};

export const STAGES = [
  "Discovered", "Indian market research", "USA market research", "Alibaba suppliers identified",
  "Supplier contacted", "Catalogue received", "Sample requested", "Sample received",
  "Product testing", "Commercially approved", "Rejected", "Ready for launch",
];

/** The stages in order, without "Rejected". */
export const FLOW = STAGES.filter((s) => s !== "Rejected");

export const SHORT: Record<string, string> = {
  "Discovered": "Discovered", "Indian market research": "India research",
  "USA market research": "USA research", "Alibaba suppliers identified": "Suppliers found",
  "Supplier contacted": "Contacted", "Catalogue received": "Catalogue in",
  "Sample requested": "Sample asked", "Sample received": "Sample in",
  "Product testing": "Testing", "Commercially approved": "Approved", "Ready for launch": "Launch ready",
};

export const WEIGHTS: [string, string, number][] = [
  ["unique", "Uniqueness in India", 20], ["tech", "New technology", 20],
  ["demand", "Indian market demand", 15], ["profit", "Profitability potential", 15],
  ["edge", "Competitive advantage", 10], ["supplier", "Supplier reliability", 10],
  ["scale", "Scalability", 5], ["compliance", "Compliance feasibility", 5],
];

/** Score from which a product counts as strong (the daily scan looks for factories from here). */
export const HI = 65;

export const isRejected = (p: Product) => p.stage === "Rejected";

/** "In demand and unique": at least 12 of 20 for uniqueness and 10 of 15 for demand. */
export const isDemandUnique = (p: Product) =>
  (p.scoreParts?.unique ?? 0) >= 12 && (p.scoreParts?.demand ?? 0) >= 10;

export const safeUrl = (u?: string) => (/^https:\/\//.test(u || "") ? (u as string) : "");

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function inquiryBody(p: Product) {
  return `Hello,

We are an established Indian consumer appliance and lifestyle brand operating under OWNAIR and SEZNIK.

We are looking for innovative products and new technologies for the Indian market.

We came across your ${p.name.toLowerCase()} and would like to explore a potential sourcing partnership.

Please share:

1. Your latest product catalogue.
2. FOB pricing for different quantities.
3. MOQ and sample cost.
4. Complete product specifications.
5. Product demonstration videos.
6. Available certifications and test reports.
7. OEM/ODM and customisation options.
8. Production lead time.
9. Your best-selling products.
10. Any new technologies or upcoming products you manufacture.

We would also like to know whether the product uses any exclusive or patented technology, and whether you already export to India.

We are particularly interested in innovative products that can be introduced into the Indian market.

Looking forward to your response.

Regards,
Product Sourcing Team
Oratech Lifestyle Pvt. Ltd.`;
}

/** The first email address written in a supplier's email field, or "" if there is none. */
export function supplierEmail(v?: string): string {
  const m = (v || "").match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/);
  return m ? m[0] : "";
}
