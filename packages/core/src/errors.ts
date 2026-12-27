/**
 * Maps error tokens raised by PharmAxis database functions to user-facing messages.
 * Database functions raise `token` or `token: detail`.
 */
export const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  not_authenticated: "Your session has expired. Please sign in again.",
  report_day_not_allowed: "You can send today's report so far or yesterday's full report.",
  report_recently_requested: "A report was sent less than 5 minutes ago. Please wait a few minutes before sending another.",
  invalid_phone: "Enter a valid Ugandan phone number, e.g. 0772 123456 or +256 772 123456.",
  too_many_phones: "You can add at most 2 phone numbers for the SMS summary.",
  no_report_recipients: "Add a recipient email under End-of-day email report first, then send the report.",
  invalid_pin: "The PIN must be exactly 6 digits.",
  weak_pin: "Choose a less predictable PIN (no repeated or sequential digits).",
  invalid_login_name: "Use 2-40 letters or digits for the login name, starting with a letter.",
  login_name_taken: "That staff login is already taken. Try another name, e.g. add the surname initial.",
  full_name_required: "Enter the staff member's full name.",
  not_a_new_system_account: "The staff login could not be set up. Please try again.",
  not_a_system_account: "This person signs in with their own email and password, not a PIN.",
  permission_denied: "You do not have permission to perform this action.",
  account_inactive: "This pharmacy's subscription has ended. Your records are safe and you can still view and export them. Pay to continue selling.",
  account_suspended: "This pharmacy's account is on hold. Your records are safe. Contact PharmAxis support.",
  invalid_period: "Choose 1, 2, 3, 6 or 12 months, a custom end date, or lifetime.",
  end_date_required: "Choose an end date in the future.",
  invalid_amount: "The amount cannot be negative.",
  insufficient_stock: "There is not enough sellable stock for this item.",
  payment_total_mismatch: "Payments must equal the sale total.",
  payment_reference_required: "Enter the transaction reference for this payment.",
  cash_session_required: "Open a cash session before taking cash.",
  cash_session_closed: "This cash session is closed.",
  cash_session_already_open: "You already have an open cash session at this branch.",
  prescription_required: "This product requires a verified prescription.",
  prescription_not_verified: "The prescription must be verified before dispensing.",
  prescription_quantity_exceeded: "This exceeds the quantity remaining on the prescription.",
  dispensing_not_permitted: "Only authorised dispensers can dispense against prescriptions.",
  discount_not_permitted: "You are not permitted to give discounts.",
  discount_exceeds_limit: "The discount exceeds the permitted limit.",
  price_override_not_permitted: "You are not permitted to change prices.",
  price_below_minimum: "That price is below the lowest price allowed for this product.",
  principal_owner_protected: "The original owner of this pharmacy can't be removed, suspended or changed by another owner.",
  principal_owner_must_stay_owner: "The original owner must keep the Owner role. Transfer ownership first if someone else should own this pharmacy.",
  owner_role_must_be_org_wide: "The Owner role always covers all branches. Choose \"All branches\" for it.",
  last_owner_cannot_be_removed: "This is the only owner of this pharmacy. Make someone else a co-owner first.",
  category_required: "Choose a category for this product. If the one you need isn't listed, create it with “New category”.",
  credit_not_permitted: "Credit sales are not permitted for this customer or user.",
  credit_limit_exceeded: "This sale would exceed the customer's credit limit.",
  self_approval_not_allowed: "You cannot approve your own request.",
  invalid_status_transition: "This action is not allowed in the record's current status.",
  receipt_already_posted: "This receipt has already been posted.",
  purchase_order_not_approved: "The purchase order must be approved before receiving goods.",
  cannot_receive_expired_stock: "Expired stock cannot be received.",
  stock_changed_since_loaded: "The stock changed while you were editing (a sale or delivery). Reopen the page and try again.",
  invalid_batch: "That batch does not belong to this product.",
  invalid_quantity: "Enter the quantity as a whole number, 0 or more.",
  invalid_cost: "The cost cannot be negative.",
  expiry_date_required: "An expiry date is required for this product.",
  refund_quantity_exceeds_remaining: "The refund quantity exceeds what remains refundable.",
  sale_already_fully_refunded: "This sale has already been fully refunded.",
  uncounted_lines_remain: "Count every line before submitting the stocktake.",
  reason_required: "A reason is required.",
  device_revoked: "This device has been revoked. Contact your administrator.",
  invalid_device: "This device is not registered for this branch.",
  already_a_member: "This person is already a member of the organisation.",
  organisation_limit_reached: "You have reached the maximum number of organisations.",
  batch_quantity_is_ledger_controlled: "Stock quantities can only change through stock movements.",
  completed_sales_are_immutable: "Completed sales cannot be edited. Use a refund or reversal.",
  payment_exceeds_invoice_balance: "The payment exceeds the invoice balance.",
  map_all_items_to_products_before_verifying: "Link every prescribed item to a product before verifying.",
  cannot_change_own_roles: "You cannot change your own roles.",
  no_products_selected: "Tick at least one active product to change.",
  client_id_required: "Something went wrong preparing this request. Please try again.",
  invalid_branch: "That branch does not belong to this pharmacy.",
  not_found: "That record no longer exists.",
  support_consent_required: "Tick the box to confirm you are happy to send this report.",
  support_subject_required: "Give your request a short title.",
  support_description_too_short: "Describe the problem in a little more detail (at least 10 characters).",
  too_many_support_requests: "You have sent a lot of requests today. Please wait before sending more, or add to an existing request.",
  support_ticket_closed: "This request is closed. Reopen it to add a message.",
  invalid_attachment_path: "The attachment could not be linked to this request.",
  attachment_not_uploaded: "The attachment did not finish uploading. Please try again.",
  invalid_feedback: "That feedback could not be saved.",
  expiry_in_past: "The expiry date has already passed. Check the date on the pack.",
  invalid_percentage: "Enter a change between -99% and +1000%.",
};

export interface FriendlyError {
  token: string;
  message: string;
  detail?: string;
}

export function parseDbError(error: unknown): FriendlyError {
  const raw =
    typeof error === "string"
      ? error
      : error && typeof error === "object" && "message" in error
        ? String((error as { message: unknown }).message)
        : "Unexpected error";
  const match = raw.match(/^([a-z_]+)(?::\s*([\s\S]*))?$/);
  const token = match?.[1] ?? "unknown";
  const detail = match?.[2];
  const known = ERROR_MESSAGES[token];
  // The detail names the product and its lowest price; show it as the message.
  if (token === "price_below_minimum" && detail) return { token, message: `${detail}.`, detail };
  if (token === "category_required" && detail) return { token, message: `${detail.charAt(0).toUpperCase()}${detail.slice(1)}.`, detail };
  if (known) return { token, message: known, detail };
  if (/duplicate key value/.test(raw)) return { token: "duplicate", message: "A record with these details already exists." };
  if (/row-level security/.test(raw)) return { token: "permission_denied", message: ERROR_MESSAGES.permission_denied! };
  if (/Failed to fetch|NetworkError|fetch failed/i.test(raw)) return { token: "network", message: "Network unavailable. Check your connection." };
  return { token, message: raw.replace(/_/g, " "), detail };
}
