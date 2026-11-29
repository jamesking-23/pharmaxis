# API specification

Clients use the Supabase Data API with the user's JWT. Reads go to tables/views (RLS); writes that matter go through RPCs (`POST /rest/v1/rpc/<name>`). Errors are raised as `token` or `token: detail` (mapped in `packages/core/src/errors.ts`), e.g. `insufficient_stock`, `permission_denied: sales.refund required`, `payment_total_mismatch`.

## Sales & POS
| RPC | Input | Notes |
| --- | --- | --- |
| `complete_sale(p jsonb)` | `{client_txn_id, branch_id, device_id?, cash_session_id?, customer_id?, origin, sold_at?, receipt_number?, offline_cashier_id?, notes?, items:[{product_id, unit_id?, quantity, unit_price, discount_amount?, batch_id?, prescription_item_id?}], payments:[{payment_method_id, amount, tendered?, reference?}]}` | Returns `{sale_id, sale_number, status: created\|duplicate, total, change_given, conflicts}` |
| `refund_sale(p jsonb)` | `{client_refund_id, sale_id, kind: refund\|reversal, reason, payment_method_id, cash_session_id?, items?:[{sale_item_id, base_qty}]}` | Idempotent |
| `open_cash_session`, `close_cash_session`, `record_cash_movement` | | Blind count; variance posted |
| `get_pos_snapshot(p_branch)` | | Offline data package |
| `register_device`, `revoke_device`, `set_device_allocation` | | `devices.manage` |
| `sync_push(p_device, p_ops)` | `[{op_id, type: sale.complete\|refund.create, payload}]` (≤ 200) | Returns per-op `{op_id, status: applied\|duplicate\|rejected, result?, error?, code?}` |
| `resolve_sync_conflict` | | |

## Inventory
`post_opening_stock`, `request_stock_adjustment`, `decide_stock_adjustment`, `set_batch_status`, `recall_batch_number`, `dispose_stock`, `create_stock_transfer`, `dispatch_stock_transfer`, `receive_stock_transfer`, `cancel_stock_transfer`, `start_stocktake`, `record_stocktake_counts`, `submit_stocktake`, `approve_stocktake`, `cancel_stocktake`.

## Purchasing
`save_purchase_order`, `submit_purchase_order`, `decide_purchase_order`, `cancel_purchase_order`, `save_goods_receipt`, `post_goods_receipt`, `cancel_goods_receipt`, `record_supplier_payment`, `create_purchase_return`.

## Customers & prescriptions
`create_prescription`, `map_prescription_item`, `verify_prescription`, `close_prescription`, `record_customer_payment`.

## Finance
`record_expense`, `void_expense`.

## Organisation & staff
`create_organisation`, `complete_onboarding`, `create_staff_invitation`, `revoke_staff_invitation`, `accept_pending_invitations`, `set_member_roles`, `set_member_status`, `list_staff`, `my_permissions`.

## Reports
`dashboard_summary(org, branch?, from, to)`, `report_sales(org, branch?, from, to, group)`, `report_inventory_valuation`, `report_expiry(org, branch?, days)`, `report_low_stock`, `report_profit_and_loss`, `report_trial_balance`, `report_staff_activity`, `global_search`.

## Web HTTP routes
`GET /reports/[slug]/export` (CSV), `GET /inventory/export`, `GET /compliance/export`, `GET /settings/export/[entity]`, `GET /auth/callback`, `GET /auth/confirm`. All require a session and permission.

## Payment provider boundary (not implemented)
`payments.verification_source` (`manual`|`provider`), `status` (`recorded`|`provider_confirmed`|`failed`), `provider_txn_id`, `payment_methods.provider_integration`. A future integration would add a server-side webhook (signature-verified) that updates only these columns via a dedicated RPC.
