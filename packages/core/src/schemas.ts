import { z } from "zod";

/** Validation shared by forms (client) and route handlers/server actions (server). */
const optionalText = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD");
const blankToUndefined = (v: unknown) => (v === "" || v === null ? undefined : v);
const money = z.preprocess(
  blankToUndefined,
  z.coerce.number({ message: "Enter an amount" }).min(0, "Must be zero or more").max(1_000_000_000_000),
);
/** Optional amount: blank input → undefined (never coerced to 0 or NaN). */
const moneyOpt = z.preprocess(blankToUndefined, z.coerce.number().min(0, "Must be zero or more").max(1_000_000_000_000).optional());
/** Amount defaulting to zero when left blank. */
const money0 = z.preprocess(blankToUndefined, z.coerce.number().min(0, "Must be zero or more").max(1_000_000_000_000).default(0));
const int0 = z.preprocess(blankToUndefined, z.coerce.number().int("Whole numbers only").min(0).default(0));
const positiveInt = z.preprocess(blankToUndefined, z.coerce.number({ message: "Enter a quantity" }).int("Whole numbers only").positive("Must be greater than zero"));

export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z
    .string()
    .min(10, "Use at least 10 characters")
    .regex(/[A-Za-z]/, "Include a letter")
    .regex(/[0-9]/, "Include a number"),
});

export const passwordSchema = signUpSchema.shape.password;

export const organisationSchema = z.object({
  name: z.string().trim().min(2, "Enter the pharmacy name").max(160),
  branchName: z.string().trim().min(2, "Enter the branch name").max(160),
  branchCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,8}$/, "2–8 letters or digits, e.g. KLA1"),
  phone: optionalText(40),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]).optional(),
  address: optionalText(300),
  currency: z.string().length(3).default("UGX"),
  timezone: z.string().default("Africa/Kampala"),
});

export const branchSchema = z.object({
  name: z.string().trim().min(2).max(160),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,8}$/, "2–8 letters or digits"),
  phone: optionalText(40),
  address: optionalText(300),
  license_number: optionalText(80),
  superintendent_name: optionalText(120),
});

export const PRODUCT_KINDS = ["medicine", "medical_device", "cosmetic", "supplement", "consumable", "other"] as const;
export const PRESCRIPTION_CLASSES = ["none", "pharmacy_only", "prescription_only", "controlled"] as const;

export const productSchema = z.object({
  // Optional: left blank, a new product gets a code like PX-00042.
  sku: z.string().trim().max(60).optional().transform((v) => v || undefined),
  name: z.string().trim().min(2, "Enter the product name").max(200),
  generic_name: optionalText(200),
  kind: z.enum(PRODUCT_KINDS).default("medicine"),
  category_id: z.string().uuid().optional().or(z.literal("")).transform((v) => v || null),
  brand_id: z.string().uuid().optional().or(z.literal("")).transform((v) => v || null),
  tax_rate_id: z.string().uuid().optional().or(z.literal("")).transform((v) => v || null),
  active_ingredients: optionalText(300),
  strength: optionalText(60),
  dosage_form: optionalText(60),
  base_unit: z.string().trim().min(1).max(30).default("unit"),
  pack_size_description: optionalText(120),
  prescription_class: z.enum(PRESCRIPTION_CLASSES).default("none"),
  requires_expiry: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()).default(false),
  selling_price: money,
  default_purchase_price: moneyOpt,
  /** Lowest price per base unit a seller may agree at the till (optional). */
  min_selling_price: moneyOpt,
  reorder_level: int0,
  reorder_quantity: int0,
  barcode: optionalText(64),
  initial_batch_number: optionalText(80),
  initial_expiry_date: isoDate.optional().or(z.literal("")).transform((v) => v || null),
  notes: optionalText(1000),
});
export type ProductInput = z.infer<typeof productSchema>;

export const supplierSchema = z.object({
  name: z.string().trim().min(2, "Enter the supplier name").max(200),
  contact_person: optionalText(120),
  phone: optionalText(40),
  email: z.union([z.literal(""), z.string().trim().email()]).optional().transform((v) => v || null),
  address: optionalText(300),
  tax_identification_number: optionalText(40),
  license_number: optionalText(80),
  payment_terms_days: z.preprocess(blankToUndefined, z.coerce.number().int().min(0).max(365).default(30)),
  notes: optionalText(1000),
});

export const customerSchema = z.object({
  full_name: z.string().trim().min(2, "Enter the customer's name").max(200),
  phone: optionalText(40),
  email: z.union([z.literal(""), z.string().trim().email()]).optional().transform((v) => v || null),
  date_of_birth: isoDate.optional().or(z.literal("")).transform((v) => v || null),
  sex: z.enum(["female", "male", "other", "unspecified"]).optional().or(z.literal("")).transform((v) => v || null),
  address: optionalText(300),
  allergies: optionalText(500),
  notes: optionalText(1000),
  allow_credit: z.coerce.boolean().default(false),
  credit_limit: money0,
});

export const receiptLineSchema = z.object({
  po_line_id: z.string().uuid().nullable().optional(),
  product_id: z.string().uuid(),
  batch_number: z.string().trim().min(1, "Batch number required").max(80),
  expiry_date: isoDate.nullable().optional(),
  manufacture_date: isoDate.nullable().optional(),
  qty_received: positiveInt,
  qty_free: int0,
  unit_cost: money,
  discrepancy_note: optionalText(300),
});

export const purchaseOrderLineSchema = z.object({
  product_id: z.string().uuid(),
  qty_ordered: positiveInt,
  unit_cost_estimate: money0,
  note: optionalText(300),
});

export const expenseSchema = z.object({
  expense_date: isoDate,
  account_id: z.string().uuid("Choose a category"),
  amount: z.coerce.number().positive("Enter an amount"),
  payment_method_id: z.string().uuid("Choose how it was paid"),
  description: z.string().trim().min(2, "Describe the expense").max(300),
  payee: optionalText(160),
  reference: optionalText(80),
});

export const prescriptionSchema = z.object({
  customer_id: z.string().uuid("Choose the patient"),
  prescriber_name: z.string().trim().min(2, "Enter the prescriber"),
  prescriber_registration_no: optionalText(60),
  prescriber_facility: optionalText(160),
  prescriber_phone: optionalText(40),
  prescription_date: isoDate,
  notes: optionalText(1000),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid().nullable().optional(),
        prescribed_text: z.string().trim().min(1),
        strength: optionalText(60),
        dosage_instructions: z.string().trim().min(1, "Enter dosage instructions"),
        duration: optionalText(60),
        qty_prescribed: positiveInt,
      }),
    )
    .min(1, "Add at least one item"),
});

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  full_name: z.string().trim().min(2).max(120),
  role_ids: z.array(z.string().uuid()).min(1, "Choose at least one role"),
  branch_id: z.string().uuid().nullable().optional(),
});

export const saleItemSchema = z.object({
  product_id: z.string().uuid(),
  unit_id: z.string().uuid().nullable().optional(),
  quantity: positiveInt,
  unit_price: money,
  discount_amount: money0,
  batch_id: z.string().uuid().nullable().optional(),
  prescription_item_id: z.string().uuid().nullable().optional(),
});

export const salePaymentSchema = z.object({
  payment_method_id: z.string().uuid(),
  amount: z.coerce.number().positive(),
  tendered: moneyOpt,
  reference: z.string().trim().max(80).optional(),
});

export const saleSchema = z.object({
  client_txn_id: z.string().uuid(),
  branch_id: z.string().uuid(),
  device_id: z.string().uuid().nullable().optional(),
  cash_session_id: z.string().uuid().nullable().optional(),
  customer_id: z.string().uuid().nullable().optional(),
  origin: z.enum(["online", "offline"]).default("online"),
  sold_at: z.string().datetime().optional(),
  receipt_number: z.string().max(40).optional(),
  notes: z.string().max(500).optional(),
  items: z.array(saleItemSchema).min(1),
  payments: z.array(salePaymentSchema).min(1),
});
export type SaleInput = z.infer<typeof saleSchema>;

/** Formats the first issue of a zod error per field. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
