export type Supplier = {
  name?: string; url?: string; type?: string; years?: string; verified?: string;
  location?: string; moq?: string; price?: string; oem?: string; certs?: string;
  lead?: string; notes?: string;
  /** Public business contact details, found by the scan. */
  email?: string; phone?: string; website?: string; contact?: string; contactSrc?: string;
};

export type Product = {
  id: string;
  name: string; ref: string; vendor: string; cat: string; region: string;
  use: string; price: string; seen: string; note: string;
  /** Link to one product photo (https), shown on the card. */
  img?: string;
  /** India availability: open | part | crowd | taken | unk */
  st: string;
  stage: string;
  score: number | null;
  scoreParts?: Record<string, number>;
  scoreNote?: string;
  problem?: string; unique?: string;
  india?: Record<string, string>;
  usa?: Record<string, string>;
  innovation?: Record<string, string>;
  rec?: Record<string, string>;
  bestFit?: Record<string, string>;
  suppliers?: Supplier[];
  rejectReason?: string;
  src?: { t?: string; u?: string }[];
  added?: string; updated?: string;
  /** "request" when typed into the panel */
  origin?: string;
  requirements?: string;
  /** running | done | failed (typed requests only) */
  research?: string;
};

export type Inquiry = {
  id: string; pid: string; supplier: string; url: string; body: string;
  channel: string; status: string; updated: string;
  /** Supplier email, when one is known. */
  email?: string;
  /** Set by the site when an email went out. */
  sentAt?: string; sentTo?: string; sentBy?: string;
};

export type Meta = { lastRun?: string; summary?: string };

export type PanelData = { products: Product[]; inquiries: Inquiry[]; meta: Meta };
