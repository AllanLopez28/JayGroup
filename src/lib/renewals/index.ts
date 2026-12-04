import {
  RENEWAL_DEMO_CONSTANTS,
  createInitialRenewalOffer,
} from "@/lib/data/renewals-demo";
import type { AuditEvent, RenewalOffer } from "@/lib/renewals/types";

export interface RenewalRepository {
  getOffer(leaseId: string): Promise<RenewalOffer>;
  saveOfferWithAudit(offer: RenewalOffer, audit: AuditEvent): Promise<void>;
  saveOfferDirect(offer: RenewalOffer): Promise<void>;
  getAuditLog(offerId: string): Promise<readonly AuditEvent[]>;
  reset(): Promise<RenewalOffer>;
}

export interface FileStorage {
  put(id: string, name: string, mimeType: string, bytes: Uint8Array): Promise<void>;
  get(id: string): Promise<{ name: string; mimeType: string; bytes: Uint8Array } | null>;
  clear(): Promise<void>;
}

export interface NotificationMessage {
  id: string;
  to: string;
  subject: string;
  body: string;
  sentAtIso: string;
}

export interface NotificationService {
  send(to: string, subject: string, body: string): Promise<void>;
  listOutbox(): Promise<readonly NotificationMessage[]>;
}

export interface LeaseDocumentService {
  generateDemoPdf(title: string, subtitle: string): Uint8Array;
}

interface GlobalRenewalStore {
  offer: RenewalOffer;
  audits: AuditEvent[];
  files: Map<string, { name: string; mimeType: string; bytes: Uint8Array }>;
  outbox: NotificationMessage[];
}

const globalForRenewals = globalThis as unknown as {
  __jayGroupRenewalStore?: GlobalRenewalStore;
};

function getStore(): GlobalRenewalStore {
  if (!globalForRenewals.__jayGroupRenewalStore) {
    globalForRenewals.__jayGroupRenewalStore = {
      offer: createInitialRenewalOffer(),
      audits: [],
      files: new Map(),
      outbox: [],
    };
  }
  return globalForRenewals.__jayGroupRenewalStore;
}

const mockRenewalRepository: RenewalRepository = {
  async getOffer(leaseId: string): Promise<RenewalOffer> {
    const store = getStore();
    if (leaseId !== store.offer.leaseId) {
      throw new Error("Unauthorized lease access");
    }
    return store.offer;
  },
  async saveOfferWithAudit(offer: RenewalOffer, audit: AuditEvent): Promise<void> {
    const store = getStore();
    store.offer = offer;
    store.audits.push(audit);
  },
  async saveOfferDirect(offer: RenewalOffer): Promise<void> {
    const store = getStore();
    store.offer = offer;
  },
  async getAuditLog(offerId: string): Promise<readonly AuditEvent[]> {
    return getStore().audits.filter((a) => a.offerId === offerId);
  },
  async reset(): Promise<RenewalOffer> {
    const store = getStore();
    store.offer = createInitialRenewalOffer();
    store.audits = [];
    store.files.clear();
    return store.offer;
  },
};

const memoryFileStorage: FileStorage = {
  async put(id, name, mimeType, bytes) {
    getStore().files.set(id, { name, mimeType, bytes });
  },
  async get(id) {
    return getStore().files.get(id) ?? null;
  },
  async clear() {
    getStore().files.clear();
  },
};

const mockNotificationService: NotificationService = {
  async send(to, subject, body) {
    const msg: NotificationMessage = {
      id: crypto.randomUUID(),
      to,
      subject,
      body,
      sentAtIso: new Date().toISOString(),
    };
    getStore().outbox.push(msg);
    if (process.env.NODE_ENV !== "production") {
      console.info(`[portal-notify] -> ${to} | ${subject}`);
    }
  },
  async listOutbox() {
    return getStore().outbox;
  },
};

function escapePdfText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

const demoLeaseDocumentService: LeaseDocumentService = {
  generateDemoPdf(title: string, subtitle: string): Uint8Array {
    const line1 = escapePdfText("DEMO - NOT A LEGAL DOCUMENT");
    const line2 = escapePdfText(title);
    const line3 = escapePdfText(subtitle);
    const line4 = escapePdfText(
      `${RENEWAL_DEMO_CONSTANTS.unit} - ${RENEWAL_DEMO_CONSTANTS.building} (${RENEWAL_DEMO_CONSTANTS.ref})`
    );
    const stream = `BT /F1 16 Tf 54 740 Td (${line1}) Tj 0 -28 Td /F1 13 Tf (${line2}) Tj 0 -22 Td /F1 11 Tf (${line3}) Tj 0 -18 Td (${line4}) Tj ET`;
    const objects = [
      "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
      "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
      "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj",
      "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
      `5 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj`,
    ];

    let pdf = "%PDF-1.4\n";
    const offsets: number[] = [0];
    for (const obj of objects) {
      offsets.push(pdf.length);
      pdf += `${obj}\n`;
    }
    const xrefStart = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i < offsets.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
    return new TextEncoder().encode(pdf);
  },
};

export function getRenewalRepository(): RenewalRepository {
  const mode = process.env.RENEWALS_REPO ?? "mock";
  if (mode === "mock") {
    return mockRenewalRepository;
  }
  throw new Error(`Unsupported RENEWALS_REPO adapter: ${mode}`);
}

export function getFileStorage(): FileStorage {
  const mode = process.env.RENEWALS_STORAGE ?? "memory";
  if (mode === "memory") {
    return memoryFileStorage;
  }
  throw new Error(`Unsupported RENEWALS_STORAGE adapter: ${mode}`);
}

export function getNotificationService(): NotificationService {
  const mode = process.env.NOTIFY_MODE ?? "mock";
  if (mode === "mock") {
    return mockNotificationService;
  }
  throw new Error(`Unsupported NOTIFY_MODE adapter: ${mode}`);
}

export function getLeaseDocumentService(): LeaseDocumentService {
  return demoLeaseDocumentService;
}

export function isDemoPanelEnabled(): boolean {
  return (
    process.env.RENEWALS_REPO === "mock" &&
    process.env.NODE_ENV !== "production"
  );
}
