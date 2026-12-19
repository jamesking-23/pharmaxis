"use client";
import Dexie, { type EntityTable } from "dexie";
import type { OutboxOp } from "@pharmaxis/core";

/**
 * Durable local store for the POS (IndexedDB via Dexie). Every write that the
 * cashier relies on (outbox ops, receipts, held carts, the in-progress cart) is
 * committed in an IndexedDB transaction BEFORE the UI reports success, so a
 * crash, refresh or power cut cannot lose it.
 */
export interface LocalProduct {
  id: string;
  sku: string;
  name: string;
  generic_name: string | null;
  strength: string | null;
  dosage_form: string | null;
  base_unit: string;
  selling_price: number;
  /** Lowest price per base unit a seller may agree (owner-set); null when not set. */
  min_price?: number | null;
  prescription_class: "none" | "pharmacy_only" | "prescription_only" | "controlled";
  tax_rate_pct: number | null;
  tax_inclusive: boolean | null;
  category_id: string | null;
  search: string;
}
export interface LocalUnit { id: string; product_id: string; name: string; factor: number; selling_price: number; is_default_sale_unit: boolean }
export interface LocalBarcode { barcode: string; product_id: string; unit_id: string | null }
export interface LocalBatch { id: string; product_id: string; batch_number: string; expiry_date: string | null; qty_on_hand: number; status: "available" | "quarantined" | "recalled" | "damaged" | "disposed"; received_at: string | null }
export interface LocalPaymentMethod { id: string; code: string; name: string; kind: "cash" | "mobile_money" | "bank_transfer" | "card" | "credit" | "other"; requires_reference: boolean }

export interface CartLine {
  key: string;
  product_id: string;
  name: string;
  unit_id: string | null;
  unit_name: string;
  factor: number;
  quantity: number;
  list_price: number;
  /** Lowest price per sold unit (min price × pack factor), when the owner set one. */
  min_price?: number | null;
  unit_price: number;
  discount_amount: number;
  tax_rate_pct: number | null;
  tax_inclusive: boolean | null;
  prescription_class: LocalProduct["prescription_class"];
  prescription_item_id: string | null;
  prescription_label: string | null;
  preferred_batch_id: string | null;
  /** Product sold in packs (e.g. tablet / strip / box): the cashier must pick one before payment. */
  unit_pending?: boolean;
  /** The ways this product can be sold, captured when it was added (base unit first). */
  unit_options?: { id: string | null; name: string; factor: number; price: number }[];
  /** Lowest price per base unit, to recompute min_price when the pack changes. */
  base_min_price?: number | null;
}

export interface Cart {
  id: string;
  lines: CartLine[];
  customer: { id: string; name: string; phone: string | null; allow_credit?: boolean } | null;
  note: string;
  created_at: string;
}

export interface HeldCart extends Cart {
  label: string;
  held_at: string;
  user_id: string;
}

export interface LocalReceipt {
  client_txn_id: string;
  receipt_number: string;
  created_at: string;
  status: "synced" | "pending" | "failed";
  server_sale_id?: string | null;
  origin: "online" | "offline";
  payload: unknown;
  print: ReceiptPrintData;
}

export interface ReceiptPrintData {
  orgName: string;
  branchName: string;
  branchAddress?: string | null;
  header?: string | null;
  slogan?: string | null;
  footer?: string | null;
  number: string;
  at: string;
  cashier: string;
  customer?: string | null;
  currency: string;
  lines: { name: string; qty: number; unit: string; price: number; discount: number; total: number }[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  payments: { name: string; amount: number; reference?: string | null }[];
  change: number;
  offline: boolean;
}

export interface MetaRow { key: string; value: unknown }

class PosDb extends Dexie {
  products!: EntityTable<LocalProduct, "id">;
  units!: EntityTable<LocalUnit, "id">;
  barcodes!: EntityTable<LocalBarcode, "barcode">;
  batches!: EntityTable<LocalBatch, "id">;
  paymentMethods!: EntityTable<LocalPaymentMethod, "id">;
  outbox!: EntityTable<OutboxOp, "op_id">;
  receipts!: EntityTable<LocalReceipt, "client_txn_id">;
  held!: EntityTable<HeldCart, "id">;
  meta!: EntityTable<MetaRow, "key">;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      products: "id, sku, name, search",
      units: "id, product_id",
      barcodes: "barcode, product_id",
      batches: "id, product_id",
      paymentMethods: "id, code",
      outbox: "op_id, status, created_at, branch_id",
      receipts: "client_txn_id, created_at, status",
      held: "id, held_at",
      meta: "key",
    });
  }
}

const instances = new Map<string, PosDb>();

/** One database per organisation + branch so tenants never mix on a shared device. */
export function posDb(orgId: string, branchId: string): PosDb {
  const name = `pharmaxis-pos-${orgId}-${branchId}`;
  let db = instances.get(name);
  if (!db) {
    db = new PosDb(name);
    instances.set(name, db);
  }
  return db;
}

export async function getMeta<T>(db: PosDb, key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}

export async function setMeta(db: PosDb, key: string, value: unknown) {
  await db.meta.put({ key, value });
}

export type { PosDb };
