import type { Product, Supplier } from "./types";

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

/** A value the scan wrote that carries real information (not "Not shown" and the like). */
const known = (v?: string) => (v && !/^(not shown|not found|not in source|n\/a|unknown|-)?$/i.test(v.trim()) ? v.trim() : "");

/** "Shenzhen Neakasa Technology Co., Ltd." becomes "Shenzhen Neakasa Technology". Empty when the name is not a company name. */
export function supplierShortName(name?: string) {
  const n = known(name).replace(/\s*\(.*?\)\s*/g, " ").trim();
  if (!n || /^not shown|listing|only$/i.test(n) || /\blisting\b/i.test(n)) return "";
  return n.replace(/[,\s]*(co\.?,?\s*ltd\.?|company limited|limited|ltd\.?|inc\.?|factory)\s*$/i, "").replace(/[,\s]+$/, "").trim();
}

/** The product's name as it reads inside a sentence: no bracketed aside, lower-case first letter. */
function productPhrase(p: Product) {
  const n = (p.name || "product").replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+/g, " ").trim();
  return /^[A-Z][a-z]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n;
}

/** Subject line for an inquiry email. */
export function inquirySubject(p: Pick<Product, "name">) {
  const n = (p.name || "product").replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+/g, " ").trim();
  return `${n.length > 70 ? n.slice(0, 67).trimEnd() + "…" : n}: price, MOQ and sample for India`;
}

/**
 * The first message to a factory. It names the factory and its own listing, repeats the MOQ and
 * price the listing showed, and asks five specific questions, so it reads as a real buyer's
 * enquiry and not a circular. Everything in it comes from the saved research; nothing is invented.
 */
export function inquiryBody(p: Product, s?: Supplier) {
  const who = supplierShortName(s?.name);
  const item = productPhrase(p);
  const link = /^https:\/\/[^\s]+$/.test(s?.url || "") && /alibaba\./i.test(s?.url || "") && !/countrysearch|showroom|\/search|SearchText/i.test(s?.url || "") ? (s?.url as string) : "";
  const moq = known(s?.moq), price = known(s?.price);
  const seen = moq && price ? `Your listing shows an MOQ of ${moq} at ${price}.`
    : moq ? `Your listing shows an MOQ of ${moq}.`
    : price ? `Your listing shows a price of ${price}.` : "";
  const must = p.origin === "request" ? known(p.requirements) : "";

  const lines = [
    who ? `Hello ${who} team,` : "Hello,",
    "",
    "I am writing from Oratech Lifestyle Pvt. Ltd. in Pune, India. We sell home, kitchen and personal care appliances in India under our own brands, OWNAIR and SEZNIK, mainly on Amazon India.",
    "",
    `We found your ${item}${link ? " on Alibaba" : ""} and are considering it for our range in India.${seen ? " " + seen : ""}`,
    ...(link ? [link] : []),
    ...(must ? ["", `What we need from this product: ${must}`] : []),
    "",
    "Before we go further, could you tell us:",
    "",
    "1. Your FOB price at your MOQ and at 1,000 pieces, with our logo and our own packaging.",
    "2. Whether you can supply it for India: 230 V, 50 Hz and an Indian plug, if it is mains powered.",
    "3. The sample cost and how soon a sample could be sent to Pune.",
    "4. Which certificates and test reports you hold for this exact model.",
    "5. Whether the design is your own (patent or private mould), and whether you already supply this model to any buyer in India.",
    "",
    "A specification sheet for this model, and your catalogue if you make similar products, would also help us.",
    "",
    "Thank you,",
    "Product Sourcing Team",
    "Oratech Lifestyle Pvt. Ltd., Pune, India",
  ];
  return lines.join("\n");
}
