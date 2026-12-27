
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "accounts": {
                  Row: {
                    "account_type": Database["public"]['Enums']["account_type"],"code": string,"created_at": string,"id": string,"is_expense_category": boolean,"name": string,"org_id": string,"status": Database["public"]['Enums']["record_status"],"system_key": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_type": Database["public"]['Enums']["account_type"],"code": string,"created_at"?: string,"id"?: string,"is_expense_category"?: boolean,"name": string,"org_id": string,"status"?: Database["public"]['Enums']["record_status"],"system_key"?: string | null
                  }
                  Update: {
                    "account_type"?: Database["public"]['Enums']["account_type"],"code"?: string,"created_at"?: string,"id"?: string,"is_expense_category"?: boolean,"name"?: string,"org_id"?: string,"status"?: Database["public"]['Enums']["record_status"],"system_key"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "accounts_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"adjustment_reasons": {
                  Row: {
                    "code": string,"direction": string,"label": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"direction": string,"label": string
                  }
                  Update: {
                    "code"?: string,"direction"?: string,"label"?: string
                  }
                  Relationships: [
                    
                  ]
                },"audit_events": {
                  Row: {
                    "action": string,"actor_id": string | null,"after_data": Json | null,"before_data": Json | null,"branch_id": string | null,"created_at": string,"device_id": string | null,"entity_id": string | null,"entity_type": string,"id": number,"org_id": string,"summary": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"after_data"?: Json | null,"before_data"?: Json | null,"branch_id"?: string | null,"created_at"?: string,"device_id"?: string | null,"entity_id"?: string | null,"entity_type": string,"id"?: never,"org_id": string,"summary"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"after_data"?: Json | null,"before_data"?: Json | null,"branch_id"?: string | null,"created_at"?: string,"device_id"?: string | null,"entity_id"?: string | null,"entity_type"?: string,"id"?: never,"org_id"?: string,"summary"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_events_actor_id_fkey_profile"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_events_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_events_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "audit_events_device_id_fkey"
      columns: ["device_id"]
isOneToOne: false
      referencedRelation: "devices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_events_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"batches": {
                  Row: {
                    "batch_number": string,"branch_id": string,"created_at": string,"created_by": string | null,"expiry_date": string | null,"id": string,"manufacture_date": string | null,"org_id": string,"parent_batch_id": string | null,"product_id": string,"qty_on_hand": number,"qty_received": number,"received_at": string,"source_id": string | null,"source_type": string,"status": Database["public"]['Enums']["batch_status"],"status_reason": string | null,"supplier_id": string | null,"unit_cost": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_number": string,"branch_id": string,"created_at"?: string,"created_by"?: string | null,"expiry_date"?: string | null,"id"?: string,"manufacture_date"?: string | null,"org_id": string,"parent_batch_id"?: string | null,"product_id": string,"qty_on_hand"?: number,"qty_received": number,"received_at"?: string,"source_id"?: string | null,"source_type": string,"status"?: Database["public"]['Enums']["batch_status"],"status_reason"?: string | null,"supplier_id"?: string | null,"unit_cost": number,"updated_at"?: string
                  }
                  Update: {
                    "batch_number"?: string,"branch_id"?: string,"created_at"?: string,"created_by"?: string | null,"expiry_date"?: string | null,"id"?: string,"manufacture_date"?: string | null,"org_id"?: string,"parent_batch_id"?: string | null,"product_id"?: string,"qty_on_hand"?: number,"qty_received"?: number,"received_at"?: string,"source_id"?: string | null,"source_type"?: string,"status"?: Database["public"]['Enums']["batch_status"],"status_reason"?: string | null,"supplier_id"?: string | null,"unit_cost"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "batches_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "batches_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "batches_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "batches_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "batches_parent_batch_id_fkey"
      columns: ["parent_batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "batches_parent_batch_id_fkey"
      columns: ["parent_batch_id"]
isOneToOne: false
      referencedRelation: "v_batch_costs"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "batches_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "batches_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "v_supplier_balances"
      referencedColumns: ["supplier_id"]
    }
                  ]
                },"branch_hours": {
                  Row: {
                    "branch_id": string,"closes_at": string | null,"is_closed": boolean,"opens_at": string | null,"org_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"closes_at"?: string | null,"is_closed"?: boolean,"opens_at"?: string | null,"org_id": string,"weekday": number
                  }
                  Update: {
                    "branch_id"?: string,"closes_at"?: string | null,"is_closed"?: boolean,"opens_at"?: string | null,"org_id"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "branch_hours_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "branch_hours_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "branch_hours_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"branches": {
                  Row: {
                    "address": string | null,"code": string,"created_at": string,"email": string | null,"id": string,"license_number": string | null,"name": string,"org_id": string,"phone": string | null,"status": Database["public"]['Enums']["record_status"],"superintendent_name": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"code": string,"created_at"?: string,"email"?: string | null,"id"?: string,"license_number"?: string | null,"name": string,"org_id": string,"phone"?: string | null,"status"?: Database["public"]['Enums']["record_status"],"superintendent_name"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"code"?: string,"created_at"?: string,"email"?: string | null,"id"?: string,"license_number"?: string | null,"name"?: string,"org_id"?: string,"phone"?: string | null,"status"?: Database["public"]['Enums']["record_status"],"superintendent_name"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "branches_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"cash_movements": {
                  Row: {
                    "amount": number,"branch_id": string,"cash_session_id": string,"counter_account_id": string,"created_at": string,"created_by": string,"id": string,"kind": string,"org_id": string,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"branch_id": string,"cash_session_id": string,"counter_account_id": string,"created_at"?: string,"created_by": string,"id"?: string,"kind": string,"org_id": string,"reason": string
                  }
                  Update: {
                    "amount"?: number,"branch_id"?: string,"cash_session_id"?: string,"counter_account_id"?: string,"created_at"?: string,"created_by"?: string,"id"?: string,"kind"?: string,"org_id"?: string,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_movements_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_movements_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "cash_movements_cash_session_id_fkey"
      columns: ["cash_session_id"]
isOneToOne: false
      referencedRelation: "cash_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_movements_counter_account_id_fkey"
      columns: ["counter_account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_movements_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_movements_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"cash_sessions": {
                  Row: {
                    "auto_opened": boolean,"branch_id": string,"closed_at": string | null,"closed_by": string | null,"closing_notes": string | null,"counted_cash": number | null,"device_id": string | null,"expected_cash": number | null,"id": string,"opened_at": string,"opened_by": string,"opening_float": number,"org_id": string,"session_number": string,"status": string,"variance": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auto_opened"?: boolean,"branch_id": string,"closed_at"?: string | null,"closed_by"?: string | null,"closing_notes"?: string | null,"counted_cash"?: number | null,"device_id"?: string | null,"expected_cash"?: number | null,"id"?: string,"opened_at"?: string,"opened_by": string,"opening_float"?: number,"org_id": string,"session_number": string,"status"?: string,"variance"?: number | null
                  }
                  Update: {
                    "auto_opened"?: boolean,"branch_id"?: string,"closed_at"?: string | null,"closed_by"?: string | null,"closing_notes"?: string | null,"counted_cash"?: number | null,"device_id"?: string | null,"expected_cash"?: number | null,"id"?: string,"opened_at"?: string,"opened_by"?: string,"opening_float"?: number,"org_id"?: string,"session_number"?: string,"status"?: string,"variance"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_sessions_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_sessions_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "cash_sessions_closed_by_fkey_profile"
      columns: ["closed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_sessions_device_id_fkey"
      columns: ["device_id"]
isOneToOne: false
      referencedRelation: "devices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_sessions_opened_by_fkey_profile"
      columns: ["opened_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_sessions_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"customer_account_entries": {
                  Row: {
                    "amount": number,"branch_id": string,"created_at": string,"created_by": string | null,"customer_id": string,"entry_type": string,"id": string,"org_id": string,"payment_method_id": string | null,"reference": string | null,"sale_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"branch_id": string,"created_at"?: string,"created_by"?: string | null,"customer_id": string,"entry_type": string,"id"?: string,"org_id": string,"payment_method_id"?: string | null,"reference"?: string | null,"sale_id"?: string | null
                  }
                  Update: {
                    "amount"?: number,"branch_id"?: string,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string,"entry_type"?: string,"id"?: string,"org_id"?: string,"payment_method_id"?: string | null,"reference"?: string | null,"sale_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_account_entries_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_account_entries_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "customer_account_entries_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_account_entries_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_account_entries_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_customer_balances"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "customer_account_entries_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_account_entries_payment_method_id_fkey"
      columns: ["payment_method_id"]
isOneToOne: false
      referencedRelation: "payment_methods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_account_entries_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    }
                  ]
                },"customers": {
                  Row: {
                    "address": string | null,"allergies": string | null,"allow_credit": boolean,"created_at": string,"created_by": string | null,"credit_limit": number,"date_of_birth": string | null,"email": string | null,"full_name": string,"id": string,"notes": string | null,"org_id": string,"phone": string | null,"sex": string | null,"status": Database["public"]['Enums']["record_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"allergies"?: string | null,"allow_credit"?: boolean,"created_at"?: string,"created_by"?: string | null,"credit_limit"?: number,"date_of_birth"?: string | null,"email"?: string | null,"full_name": string,"id"?: string,"notes"?: string | null,"org_id": string,"phone"?: string | null,"sex"?: string | null,"status"?: Database["public"]['Enums']["record_status"],"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"allergies"?: string | null,"allow_credit"?: boolean,"created_at"?: string,"created_by"?: string | null,"credit_limit"?: number,"date_of_birth"?: string | null,"email"?: string | null,"full_name"?: string,"id"?: string,"notes"?: string | null,"org_id"?: string,"phone"?: string | null,"sex"?: string | null,"status"?: Database["public"]['Enums']["record_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customers_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customers_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_report_runs": {
                  Row: {
                    "attempts": number,"created_at": string,"error": string | null,"id": string,"kind": string,"org_id": string,"payload": NonNullable<Json>,"recipients": (string)[],"report_date": string,"requested_by": string | null,"requested_by_profile": string | null,"sent_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"error"?: string | null,"id"?: string,"kind"?: string,"org_id": string,"payload": NonNullable<Json>,"recipients"?: (string)[],"report_date": string,"requested_by"?: string | null,"requested_by_profile"?: string | null,"sent_at"?: string | null,"status": string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"error"?: string | null,"id"?: string,"kind"?: string,"org_id"?: string,"payload"?: NonNullable<Json>,"recipients"?: (string)[],"report_date"?: string,"requested_by"?: string | null,"requested_by_profile"?: string | null,"sent_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_report_runs_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "daily_report_runs_requested_by_profile_fkey"
      columns: ["requested_by_profile"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"devices": {
                  Row: {
                    "branch_id": string,"code": string,"created_at": string,"id": string,"last_seen_at": string | null,"last_sync_at": string | null,"name": string,"offline_allocation_pct": number,"org_id": string,"platform": Database["public"]['Enums']["device_platform"],"registered_by": string | null,"revoked_at": string | null,"status": Database["public"]['Enums']["device_status"],"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"code": string,"created_at"?: string,"id"?: string,"last_seen_at"?: string | null,"last_sync_at"?: string | null,"name": string,"offline_allocation_pct"?: number,"org_id": string,"platform"?: Database["public"]['Enums']["device_platform"],"registered_by"?: string | null,"revoked_at"?: string | null,"status"?: Database["public"]['Enums']["device_status"],"user_agent"?: string | null
                  }
                  Update: {
                    "branch_id"?: string,"code"?: string,"created_at"?: string,"id"?: string,"last_seen_at"?: string | null,"last_sync_at"?: string | null,"name"?: string,"offline_allocation_pct"?: number,"org_id"?: string,"platform"?: Database["public"]['Enums']["device_platform"],"registered_by"?: string | null,"revoked_at"?: string | null,"status"?: Database["public"]['Enums']["device_status"],"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "devices_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devices_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "devices_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devices_registered_by_fkey_profile"
      columns: ["registered_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"dispensing_records": {
                  Row: {
                    "batch_numbers": string | null,"branch_id": string,"dispensed_at": string,"dispensed_by": string,"id": string,"org_id": string,"prescription_id": string,"prescription_item_id": string,"product_id": string,"qty": number,"sale_id": string,"sale_item_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_numbers"?: string | null,"branch_id": string,"dispensed_at"?: string,"dispensed_by": string,"id"?: string,"org_id": string,"prescription_id": string,"prescription_item_id": string,"product_id": string,"qty": number,"sale_id": string,"sale_item_id": string
                  }
                  Update: {
                    "batch_numbers"?: string | null,"branch_id"?: string,"dispensed_at"?: string,"dispensed_by"?: string,"id"?: string,"org_id"?: string,"prescription_id"?: string,"prescription_item_id"?: string,"product_id"?: string,"qty"?: number,"sale_id"?: string,"sale_item_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dispensing_records_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dispensing_records_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "dispensing_records_dispensed_by_fkey_profile"
      columns: ["dispensed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dispensing_records_prescription_id_fkey"
      columns: ["prescription_id"]
isOneToOne: false
      referencedRelation: "prescriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dispensing_records_prescription_item_id_fkey"
      columns: ["prescription_item_id"]
isOneToOne: false
      referencedRelation: "prescription_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dispensing_records_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dispensing_records_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "dispensing_records_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "dispensing_records_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "dispensing_records_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dispensing_records_sale_item_id_fkey"
      columns: ["sale_item_id"]
isOneToOne: false
      referencedRelation: "sale_items"
      referencedColumns: ["id"]
    }
                  ]
                },"disposal_records": {
                  Row: {
                    "authority_reference": string | null,"batch_id": string,"branch_id": string,"created_by": string,"disposal_number": string,"disposed_at": string,"id": string,"method": string,"org_id": string,"product_id": string,"qty": number,"reason": string,"unit_cost": number,"witness_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "authority_reference"?: string | null,"batch_id": string,"branch_id": string,"created_by": string,"disposal_number": string,"disposed_at"?: string,"id"?: string,"method": string,"org_id": string,"product_id": string,"qty": number,"reason": string,"unit_cost": number,"witness_name"?: string | null
                  }
                  Update: {
                    "authority_reference"?: string | null,"batch_id"?: string,"branch_id"?: string,"created_by"?: string,"disposal_number"?: string,"disposed_at"?: string,"id"?: string,"method"?: string,"org_id"?: string,"product_id"?: string,"qty"?: number,"reason"?: string,"unit_cost"?: number,"witness_name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "disposal_records_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "disposal_records_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "v_batch_costs"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "disposal_records_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "disposal_records_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "disposal_records_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "disposal_records_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "disposal_records_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "disposal_records_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "disposal_records_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "disposal_records_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    }
                  ]
                },"document_counters": {
                  Row: {
                    "doc_type": string,"last_value": number,"org_id": string,"scope_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "doc_type": string,"last_value"?: number,"org_id": string,"scope_key": string
                  }
                  Update: {
                    "doc_type"?: string,"last_value"?: number,"org_id"?: string,"scope_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_counters_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"dosage_forms": {
                  Row: {
                    "id": string,"name": string,"org_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string,"org_id": string
                  }
                  Update: {
                    "id"?: string,"name"?: string,"org_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dosage_forms_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "account_id": string,"amount": number,"attachment_path": string | null,"branch_id": string,"created_at": string,"created_by": string,"description": string,"expense_date": string,"expense_number": string,"id": string,"org_id": string,"payee": string | null,"payment_method_id": string,"reference": string | null,"status": string,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"amount": number,"attachment_path"?: string | null,"branch_id": string,"created_at"?: string,"created_by": string,"description": string,"expense_date": string,"expense_number": string,"id"?: string,"org_id": string,"payee"?: string | null,"payment_method_id": string,"reference"?: string | null,"status"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "account_id"?: string,"amount"?: number,"attachment_path"?: string | null,"branch_id"?: string,"created_at"?: string,"created_by"?: string,"description"?: string,"expense_date"?: string,"expense_number"?: string,"id"?: string,"org_id"?: string,"payee"?: string | null,"payment_method_id"?: string,"reference"?: string | null,"status"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "expenses_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_payment_method_id_fkey"
      columns: ["payment_method_id"]
isOneToOne: false
      referencedRelation: "payment_methods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_voided_by_fkey_profile"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"goods_receipt_lines": {
                  Row: {
                    "batch_id": string | null,"batch_number": string,"discrepancy_note": string | null,"expiry_date": string | null,"grn_id": string,"id": string,"manufacture_date": string | null,"po_line_id": string | null,"product_id": string,"qty_free": number,"qty_received": number,"unit_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id"?: string | null,"batch_number": string,"discrepancy_note"?: string | null,"expiry_date"?: string | null,"grn_id": string,"id"?: string,"manufacture_date"?: string | null,"po_line_id"?: string | null,"product_id": string,"qty_free"?: number,"qty_received": number,"unit_cost": number
                  }
                  Update: {
                    "batch_id"?: string | null,"batch_number"?: string,"discrepancy_note"?: string | null,"expiry_date"?: string | null,"grn_id"?: string,"id"?: string,"manufacture_date"?: string | null,"po_line_id"?: string | null,"product_id"?: string,"qty_free"?: number,"qty_received"?: number,"unit_cost"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "goods_receipt_lines_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipt_lines_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "v_batch_costs"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "goods_receipt_lines_grn_id_fkey"
      columns: ["grn_id"]
isOneToOne: false
      referencedRelation: "goods_receipts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipt_lines_po_line_id_fkey"
      columns: ["po_line_id"]
isOneToOne: false
      referencedRelation: "purchase_order_lines"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipt_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipt_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "goods_receipt_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "goods_receipt_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    }
                  ]
                },"goods_receipts": {
                  Row: {
                    "branch_id": string,"created_at": string,"created_by": string,"grn_number": string,"id": string,"notes": string | null,"org_id": string,"po_id": string | null,"posted_at": string | null,"posted_by": string | null,"received_date": string,"status": string,"supplier_id": string,"supplier_invoice_date": string | null,"supplier_invoice_number": string | null,"total_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"created_at"?: string,"created_by": string,"grn_number": string,"id"?: string,"notes"?: string | null,"org_id": string,"po_id"?: string | null,"posted_at"?: string | null,"posted_by"?: string | null,"received_date"?: string,"status"?: string,"supplier_id": string,"supplier_invoice_date"?: string | null,"supplier_invoice_number"?: string | null,"total_cost"?: number
                  }
                  Update: {
                    "branch_id"?: string,"created_at"?: string,"created_by"?: string,"grn_number"?: string,"id"?: string,"notes"?: string | null,"org_id"?: string,"po_id"?: string | null,"posted_at"?: string | null,"posted_by"?: string | null,"received_date"?: string,"status"?: string,"supplier_id"?: string,"supplier_invoice_date"?: string | null,"supplier_invoice_number"?: string | null,"total_cost"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "goods_receipts_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipts_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "goods_receipts_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipts_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipts_po_id_fkey"
      columns: ["po_id"]
isOneToOne: false
      referencedRelation: "purchase_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipts_posted_by_fkey_profile"
      columns: ["posted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipts_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipts_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "v_supplier_balances"
      referencedColumns: ["supplier_id"]
    }
                  ]
                },"help_article_revisions": {
                  Row: {
                    "article_id": string,"id": number,"saved_at": string,"saved_by": string,"snapshot": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "article_id": string,"id"?: never,"saved_at"?: string,"saved_by": string,"snapshot": NonNullable<Json>
                  }
                  Update: {
                    "article_id"?: string,"id"?: never,"saved_at"?: string,"saved_by"?: string,"snapshot"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "help_article_revisions_article_id_fkey"
      columns: ["article_id"]
isOneToOne: false
      referencedRelation: "help_articles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "help_article_revisions_saved_by_profile_fkey"
      columns: ["saved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"help_articles": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string,"id": string,"keywords": (string)[],"kind": string,"module": string,"outdated_note": string | null,"slug": string,"status": string,"steps": (string)[],"summary": string,"title": string,"updated_at": string,"updated_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"created_by": string,"id"?: string,"keywords"?: (string)[],"kind"?: string,"module": string,"outdated_note"?: string | null,"slug": string,"status"?: string,"steps"?: (string)[],"summary"?: string,"title": string,"updated_at"?: string,"updated_by": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string,"id"?: string,"keywords"?: (string)[],"kind"?: string,"module"?: string,"outdated_note"?: string | null,"slug"?: string,"status"?: string,"steps"?: (string)[],"summary"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "help_articles_created_by_profile_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "help_articles_updated_by_profile_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"help_feedback": {
                  Row: {
                    "app_version": string | null,"article_slug": string | null,"comment": string | null,"created_at": string,"helpful": boolean | null,"id": string,"kind": string,"org_id": string | null,"platform": string,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "app_version"?: string | null,"article_slug"?: string | null,"comment"?: string | null,"created_at"?: string,"helpful"?: boolean | null,"id"?: string,"kind": string,"org_id"?: string | null,"platform"?: string,"status"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "app_version"?: string | null,"article_slug"?: string | null,"comment"?: string | null,"created_at"?: string,"helpful"?: boolean | null,"id"?: string,"kind"?: string,"org_id"?: string | null,"platform"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "help_feedback_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "help_feedback_user_profile_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"inspection_records": {
                  Row: {
                    "attachment_path": string | null,"authority": string,"branch_id": string,"corrective_actions": string | null,"created_at": string,"created_by": string,"findings": string | null,"follow_up_date": string | null,"id": string,"inspection_date": string,"inspection_type": string,"inspector_names": string | null,"org_id": string,"outcome": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attachment_path"?: string | null,"authority": string,"branch_id": string,"corrective_actions"?: string | null,"created_at"?: string,"created_by": string,"findings"?: string | null,"follow_up_date"?: string | null,"id"?: string,"inspection_date": string,"inspection_type"?: string,"inspector_names"?: string | null,"org_id": string,"outcome": string
                  }
                  Update: {
                    "attachment_path"?: string | null,"authority"?: string,"branch_id"?: string,"corrective_actions"?: string | null,"created_at"?: string,"created_by"?: string,"findings"?: string | null,"follow_up_date"?: string | null,"id"?: string,"inspection_date"?: string,"inspection_type"?: string,"inspector_names"?: string | null,"org_id"?: string,"outcome"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inspection_records_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspection_records_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "inspection_records_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspection_records_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"journal_entries": {
                  Row: {
                    "branch_id": string | null,"created_at": string,"entry_date": string,"entry_number": string,"id": string,"memo": string | null,"org_id": string,"posted_by": string | null,"reverses_entry_id": string | null,"source_id": string | null,"source_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id"?: string | null,"created_at"?: string,"entry_date": string,"entry_number": string,"id"?: string,"memo"?: string | null,"org_id": string,"posted_by"?: string | null,"reverses_entry_id"?: string | null,"source_id"?: string | null,"source_type": string
                  }
                  Update: {
                    "branch_id"?: string | null,"created_at"?: string,"entry_date"?: string,"entry_number"?: string,"id"?: string,"memo"?: string | null,"org_id"?: string,"posted_by"?: string | null,"reverses_entry_id"?: string | null,"source_id"?: string | null,"source_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_entries_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_entries_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "journal_entries_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_entries_posted_by_fkey_profile"
      columns: ["posted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_entries_reverses_entry_id_fkey"
      columns: ["reverses_entry_id"]
isOneToOne: false
      referencedRelation: "journal_entries"
      referencedColumns: ["id"]
    }
                  ]
                },"journal_lines": {
                  Row: {
                    "account_id": string,"branch_id": string | null,"credit": number,"debit": number,"entry_id": string,"id": number,"memo": string | null,"org_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"branch_id"?: string | null,"credit"?: number,"debit"?: number,"entry_id": string,"id"?: never,"memo"?: string | null,"org_id": string
                  }
                  Update: {
                    "account_id"?: string,"branch_id"?: string | null,"credit"?: number,"debit"?: number,"entry_id"?: string,"id"?: never,"memo"?: string | null,"org_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_lines_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_lines_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_lines_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "journal_lines_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "journal_entries"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "created_at": string,"id": string,"is_owner": boolean,"job_title": string | null,"org_id": string,"status": Database["public"]['Enums']["membership_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_owner"?: boolean,"job_title"?: string | null,"org_id": string,"status"?: Database["public"]['Enums']["membership_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_owner"?: boolean,"job_title"?: string | null,"org_id"?: string,"status"?: Database["public"]['Enums']["membership_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_user_id_fkey_profile"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"organisation_settings": {
                  Row: {
                    "allow_credit_sales": boolean,"allow_self_approval": boolean,"daily_report_delay_minutes": number,"daily_report_enabled": boolean,"daily_report_recipients": (string)[],"daily_report_sms_phones": (string)[],"enforce_prescription_link": boolean,"expiry_alert_days": number,"expiry_critical_days": number,"low_stock_alerts": boolean,"max_discount_pct": number,"min_days_to_expiry_for_sale": number,"org_id": string,"receipt_footer": string,"receipt_header": string | null,"receipt_show_tax": boolean,"receipt_slogan": string | null,"require_adjustment_approval": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_credit_sales"?: boolean,"allow_self_approval"?: boolean,"daily_report_delay_minutes"?: number,"daily_report_enabled"?: boolean,"daily_report_recipients"?: (string)[],"daily_report_sms_phones"?: (string)[],"enforce_prescription_link"?: boolean,"expiry_alert_days"?: number,"expiry_critical_days"?: number,"low_stock_alerts"?: boolean,"max_discount_pct"?: number,"min_days_to_expiry_for_sale"?: number,"org_id": string,"receipt_footer"?: string,"receipt_header"?: string | null,"receipt_show_tax"?: boolean,"receipt_slogan"?: string | null,"require_adjustment_approval"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "allow_credit_sales"?: boolean,"allow_self_approval"?: boolean,"daily_report_delay_minutes"?: number,"daily_report_enabled"?: boolean,"daily_report_recipients"?: (string)[],"daily_report_sms_phones"?: (string)[],"enforce_prescription_link"?: boolean,"expiry_alert_days"?: number,"expiry_critical_days"?: number,"low_stock_alerts"?: boolean,"max_discount_pct"?: number,"min_days_to_expiry_for_sale"?: number,"org_id"?: string,"receipt_footer"?: string,"receipt_header"?: string | null,"receipt_show_tax"?: boolean,"receipt_slogan"?: string | null,"require_adjustment_approval"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_settings_org_id_fkey"
      columns: ["org_id"]
isOneToOne: true
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"organisations": {
                  Row: {
                    "access_changed_at": string | null,"access_status": string,"address": string | null,"country_code": string,"created_at": string,"created_by": string | null,"currency_code": string,"email": string | null,"id": string,"legal_name": string | null,"logo_path": string | null,"name": string,"onboarding_completed_at": string | null,"paid_until": string | null,"phone": string | null,"plan_code": string,"plan_status": string,"principal_owner_id": string | null,"registration_number": string | null,"suspended_from": string | null,"suspended_reason": string | null,"tax_identification_number": string | null,"timezone": string,"trial_ends_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_changed_at"?: string | null,"access_status"?: string,"address"?: string | null,"country_code"?: string,"created_at"?: string,"created_by"?: string | null,"currency_code"?: string,"email"?: string | null,"id"?: string,"legal_name"?: string | null,"logo_path"?: string | null,"name": string,"onboarding_completed_at"?: string | null,"paid_until"?: string | null,"phone"?: string | null,"plan_code"?: string,"plan_status"?: string,"principal_owner_id"?: string | null,"registration_number"?: string | null,"suspended_from"?: string | null,"suspended_reason"?: string | null,"tax_identification_number"?: string | null,"timezone"?: string,"trial_ends_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "access_changed_at"?: string | null,"access_status"?: string,"address"?: string | null,"country_code"?: string,"created_at"?: string,"created_by"?: string | null,"currency_code"?: string,"email"?: string | null,"id"?: string,"legal_name"?: string | null,"logo_path"?: string | null,"name"?: string,"onboarding_completed_at"?: string | null,"paid_until"?: string | null,"phone"?: string | null,"plan_code"?: string,"plan_status"?: string,"principal_owner_id"?: string | null,"registration_number"?: string | null,"suspended_from"?: string | null,"suspended_reason"?: string | null,"tax_identification_number"?: string | null,"timezone"?: string,"trial_ends_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisations_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisations_principal_owner_profile_fkey"
      columns: ["principal_owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_methods": {
                  Row: {
                    "account_id": string,"code": string,"created_at": string,"id": string,"kind": Database["public"]['Enums']["payment_kind"],"name": string,"org_id": string,"provider_integration": string | null,"requires_reference": boolean,"sort_order": number,"status": Database["public"]['Enums']["record_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"code": string,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["payment_kind"],"name": string,"org_id": string,"provider_integration"?: string | null,"requires_reference"?: boolean,"sort_order"?: number,"status"?: Database["public"]['Enums']["record_status"]
                  }
                  Update: {
                    "account_id"?: string,"code"?: string,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["payment_kind"],"name"?: string,"org_id"?: string,"provider_integration"?: string | null,"requires_reference"?: boolean,"sort_order"?: number,"status"?: Database["public"]['Enums']["record_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_methods_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_methods_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"branch_id": string,"change_given": number,"created_at": string,"id": string,"method_kind": Database["public"]['Enums']["payment_kind"],"org_id": string,"payment_method_id": string,"provider_txn_id": string | null,"reference": string | null,"sale_id": string,"status": string,"tendered": number | null,"verification_source": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"branch_id": string,"change_given"?: number,"created_at"?: string,"id"?: string,"method_kind": Database["public"]['Enums']["payment_kind"],"org_id": string,"payment_method_id": string,"provider_txn_id"?: string | null,"reference"?: string | null,"sale_id": string,"status"?: string,"tendered"?: number | null,"verification_source"?: string
                  }
                  Update: {
                    "amount"?: number,"branch_id"?: string,"change_given"?: number,"created_at"?: string,"id"?: string,"method_kind"?: Database["public"]['Enums']["payment_kind"],"org_id"?: string,"payment_method_id"?: string,"provider_txn_id"?: string | null,"reference"?: string | null,"sale_id"?: string,"status"?: string,"tendered"?: number | null,"verification_source"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_payment_method_id_fkey"
      columns: ["payment_method_id"]
isOneToOne: false
      referencedRelation: "payment_methods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "code": string,"description": string,"is_sensitive": boolean,"module": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description": string,"is_sensitive"?: boolean,"module": string
                  }
                  Update: {
                    "code"?: string,"description"?: string,"is_sensitive"?: boolean,"module"?: string
                  }
                  Relationships: [
                    
                  ]
                },"platform_actions": {
                  Row: {
                    "action": string,"actor_id": string | null,"after_data": Json | null,"before_data": Json | null,"created_at": string,"id": number,"note": string | null,"org_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"after_data"?: Json | null,"before_data"?: Json | null,"created_at"?: string,"id"?: never,"note"?: string | null,"org_id": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"after_data"?: Json | null,"before_data"?: Json | null,"created_at"?: string,"id"?: never,"note"?: string | null,"org_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_actions_actor_profile_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "platform_actions_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_payments": {
                  Row: {
                    "amount": number,"created_at": string,"currency_code": string | null,"id": number,"note": string | null,"org_id": string,"paid_until_after": string | null,"period": string,"recorded_by": string | null,"reference": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"currency_code"?: string | null,"id"?: never,"note"?: string | null,"org_id": string,"paid_until_after"?: string | null,"period": string,"recorded_by"?: string | null,"reference"?: string | null
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"currency_code"?: string | null,"id"?: never,"note"?: string | null,"org_id"?: string,"paid_until_after"?: string | null,"period"?: string,"recorded_by"?: string | null,"reference"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_payments_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "platform_payments_recorded_by_profile_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_settings": {
                  Row: {
                    "id": boolean,"offline_grace_hours": number,"payment_instructions": string | null,"sms_daily_cap": number,"sms_low_balance_alert": number | null,"sms_monthly_allowance": number,"sms_quiet_end": string,"sms_quiet_start": string,"trial_days": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"offline_grace_hours"?: number,"payment_instructions"?: string | null,"sms_daily_cap"?: number,"sms_low_balance_alert"?: number | null,"sms_monthly_allowance"?: number,"sms_quiet_end"?: string,"sms_quiet_start"?: string,"trial_days"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "id"?: boolean,"offline_grace_hours"?: number,"payment_instructions"?: string | null,"sms_daily_cap"?: number,"sms_low_balance_alert"?: number | null,"sms_monthly_allowance"?: number,"sms_quiet_end"?: string,"sms_quiet_start"?: string,"trial_days"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_settings_updated_by_profile_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_staff": {
                  Row: {
                    "created_at": string,"note": string | null,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"note"?: string | null,"role": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"note"?: string | null,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_staff_user_profile_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"prescription_items": {
                  Row: {
                    "dosage_instructions": string,"duration": string | null,"id": string,"prescribed_text": string,"prescription_id": string,"product_id": string | null,"qty_dispensed": number,"qty_prescribed": number,"strength": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "dosage_instructions": string,"duration"?: string | null,"id"?: string,"prescribed_text": string,"prescription_id": string,"product_id"?: string | null,"qty_dispensed"?: number,"qty_prescribed": number,"strength"?: string | null
                  }
                  Update: {
                    "dosage_instructions"?: string,"duration"?: string | null,"id"?: string,"prescribed_text"?: string,"prescription_id"?: string,"product_id"?: string | null,"qty_dispensed"?: number,"qty_prescribed"?: number,"strength"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "prescription_items_prescription_id_fkey"
      columns: ["prescription_id"]
isOneToOne: false
      referencedRelation: "prescriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescription_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescription_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "prescription_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "prescription_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    }
                  ]
                },"prescriptions": {
                  Row: {
                    "attachment_path": string | null,"branch_id": string,"close_reason": string | null,"closed_at": string | null,"closed_by": string | null,"created_at": string,"created_by": string,"customer_id": string,"id": string,"notes": string | null,"org_id": string,"prescriber_facility": string | null,"prescriber_name": string,"prescriber_phone": string | null,"prescriber_registration_no": string | null,"prescription_date": string,"prescription_number": string,"status": Database["public"]['Enums']["prescription_status"],"verification_notes": string | null,"verified_at": string | null,"verified_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attachment_path"?: string | null,"branch_id": string,"close_reason"?: string | null,"closed_at"?: string | null,"closed_by"?: string | null,"created_at"?: string,"created_by": string,"customer_id": string,"id"?: string,"notes"?: string | null,"org_id": string,"prescriber_facility"?: string | null,"prescriber_name": string,"prescriber_phone"?: string | null,"prescriber_registration_no"?: string | null,"prescription_date": string,"prescription_number": string,"status"?: Database["public"]['Enums']["prescription_status"],"verification_notes"?: string | null,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Update: {
                    "attachment_path"?: string | null,"branch_id"?: string,"close_reason"?: string | null,"closed_at"?: string | null,"closed_by"?: string | null,"created_at"?: string,"created_by"?: string,"customer_id"?: string,"id"?: string,"notes"?: string | null,"org_id"?: string,"prescriber_facility"?: string | null,"prescriber_name"?: string,"prescriber_phone"?: string | null,"prescriber_registration_no"?: string | null,"prescription_date"?: string,"prescription_number"?: string,"status"?: Database["public"]['Enums']["prescription_status"],"verification_notes"?: string | null,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "prescriptions_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "prescriptions_closed_by_fkey_profile"
      columns: ["closed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_customer_balances"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "prescriptions_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_verified_by_fkey_profile"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"price_adjustments": {
                  Row: {
                    "category_id": string | null,"created_at": string,"created_by": string,"id": string,"org_id": string,"pct": number,"product_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"created_at"?: string,"created_by": string,"id": string,"org_id": string,"pct": number,"product_count": number
                  }
                  Update: {
                    "category_id"?: string | null,"created_at"?: string,"created_by"?: string,"id"?: string,"org_id"?: string,"pct"?: number,"product_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "price_adjustments_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "price_adjustments_created_by_profile_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "price_adjustments_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"product_barcodes": {
                  Row: {
                    "barcode": string,"created_at": string,"id": string,"org_id": string,"product_id": string,"unit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "barcode": string,"created_at"?: string,"id"?: string,"org_id": string,"product_id": string,"unit_id"?: string | null
                  }
                  Update: {
                    "barcode"?: string,"created_at"?: string,"id"?: string,"org_id"?: string,"product_id"?: string,"unit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_barcodes_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_barcodes_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_barcodes_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "product_barcodes_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "product_barcodes_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "product_barcodes_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "product_units"
      referencedColumns: ["id"]
    }
                  ]
                },"product_brands": {
                  Row: {
                    "created_at": string,"id": string,"manufacturer": string | null,"name": string,"org_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"manufacturer"?: string | null,"name": string,"org_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"manufacturer"?: string | null,"name"?: string,"org_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_brands_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"product_categories": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"org_id": string,"parent_id": string | null,"status": Database["public"]['Enums']["record_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"org_id": string,"parent_id"?: string | null,"status"?: Database["public"]['Enums']["record_status"]
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"org_id"?: string,"parent_id"?: string | null,"status"?: Database["public"]['Enums']["record_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_categories_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"product_price_history": {
                  Row: {
                    "changed_at": string,"changed_by": string | null,"id": number,"new_price": number,"old_price": number | null,"org_id": string,"product_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by"?: string | null,"id"?: never,"new_price": number,"old_price"?: number | null,"org_id": string,"product_id": string
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string | null,"id"?: never,"new_price"?: number,"old_price"?: number | null,"org_id"?: string,"product_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_price_history_changed_by_fkey_profile"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_price_history_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_price_history_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "product_price_history_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "product_price_history_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    }
                  ]
                },"product_units": {
                  Row: {
                    "created_at": string,"factor": number,"id": string,"is_default_sale_unit": boolean,"name": string,"org_id": string,"product_id": string,"selling_price": number,"status": Database["public"]['Enums']["record_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"factor": number,"id"?: string,"is_default_sale_unit"?: boolean,"name": string,"org_id": string,"product_id": string,"selling_price": number,"status"?: Database["public"]['Enums']["record_status"]
                  }
                  Update: {
                    "created_at"?: string,"factor"?: number,"id"?: string,"is_default_sale_unit"?: boolean,"name"?: string,"org_id"?: string,"product_id"?: string,"selling_price"?: number,"status"?: Database["public"]['Enums']["record_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_units_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_units_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_units_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "product_units_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "product_units_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    }
                  ]
                },"products": {
                  Row: {
                    "active_ingredients": string | null,"base_unit": string,"brand_id": string | null,"category_id": string | null,"created_at": string,"created_by": string | null,"default_purchase_price": number | null,"dosage_form": string | null,"generic_name": string | null,"id": string,"initial_batch_number": string | null,"initial_expiry_date": string | null,"is_batch_tracked": boolean,"kind": Database["public"]['Enums']["product_kind"],"min_selling_price": number | null,"name": string,"notes": string | null,"org_id": string,"pack_size_description": string | null,"prescription_class": Database["public"]['Enums']["prescription_class"],"reorder_level": number,"reorder_quantity": number,"requires_expiry": boolean,"selling_price": number,"sku": string,"status": Database["public"]['Enums']["record_status"],"strength": string | null,"tax_rate_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active_ingredients"?: string | null,"base_unit"?: string,"brand_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"default_purchase_price"?: number | null,"dosage_form"?: string | null,"generic_name"?: string | null,"id"?: string,"initial_batch_number"?: string | null,"initial_expiry_date"?: string | null,"is_batch_tracked"?: boolean,"kind"?: Database["public"]['Enums']["product_kind"],"min_selling_price"?: number | null,"name": string,"notes"?: string | null,"org_id": string,"pack_size_description"?: string | null,"prescription_class"?: Database["public"]['Enums']["prescription_class"],"reorder_level"?: number,"reorder_quantity"?: number,"requires_expiry"?: boolean,"selling_price"?: number,"sku": string,"status"?: Database["public"]['Enums']["record_status"],"strength"?: string | null,"tax_rate_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active_ingredients"?: string | null,"base_unit"?: string,"brand_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"default_purchase_price"?: number | null,"dosage_form"?: string | null,"generic_name"?: string | null,"id"?: string,"initial_batch_number"?: string | null,"initial_expiry_date"?: string | null,"is_batch_tracked"?: boolean,"kind"?: Database["public"]['Enums']["product_kind"],"min_selling_price"?: number | null,"name"?: string,"notes"?: string | null,"org_id"?: string,"pack_size_description"?: string | null,"prescription_class"?: Database["public"]['Enums']["prescription_class"],"reorder_level"?: number,"reorder_quantity"?: number,"requires_expiry"?: boolean,"selling_price"?: number,"sku"?: string,"status"?: Database["public"]['Enums']["record_status"],"strength"?: string | null,"tax_rate_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "product_brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_tax_rate_id_fkey"
      columns: ["tax_rate_id"]
isOneToOne: false
      referencedRelation: "tax_rates"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"default_org_id": string | null,"email": string,"full_name": string,"id": string,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"default_org_id"?: string | null,"email": string,"full_name"?: string,"id": string,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"default_org_id"?: string | null,"email"?: string,"full_name"?: string,"id"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_default_org_fk"
      columns: ["default_org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_order_lines": {
                  Row: {
                    "id": string,"note": string | null,"po_id": string,"product_id": string,"qty_ordered": number,"qty_received": number,"unit_cost_estimate": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"note"?: string | null,"po_id": string,"product_id": string,"qty_ordered": number,"qty_received"?: number,"unit_cost_estimate"?: number
                  }
                  Update: {
                    "id"?: string,"note"?: string | null,"po_id"?: string,"product_id"?: string,"qty_ordered"?: number,"qty_received"?: number,"unit_cost_estimate"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_order_lines_po_id_fkey"
      columns: ["po_id"]
isOneToOne: false
      referencedRelation: "purchase_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_order_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_order_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "purchase_order_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "purchase_order_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    }
                  ]
                },"purchase_orders": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"branch_id": string,"cancelled_reason": string | null,"created_at": string,"created_by": string,"decision_notes": string | null,"expected_date": string | null,"id": string,"notes": string | null,"order_date": string,"org_id": string,"po_number": string,"status": Database["public"]['Enums']["po_status"],"submitted_at": string | null,"supplier_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"branch_id": string,"cancelled_reason"?: string | null,"created_at"?: string,"created_by": string,"decision_notes"?: string | null,"expected_date"?: string | null,"id"?: string,"notes"?: string | null,"order_date"?: string,"org_id": string,"po_number": string,"status"?: Database["public"]['Enums']["po_status"],"submitted_at"?: string | null,"supplier_id": string,"updated_at"?: string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"branch_id"?: string,"cancelled_reason"?: string | null,"created_at"?: string,"created_by"?: string,"decision_notes"?: string | null,"expected_date"?: string | null,"id"?: string,"notes"?: string | null,"order_date"?: string,"org_id"?: string,"po_number"?: string,"status"?: Database["public"]['Enums']["po_status"],"submitted_at"?: string | null,"supplier_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_orders_approved_by_fkey_profile"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "purchase_orders_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_orders_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "v_supplier_balances"
      referencedColumns: ["supplier_id"]
    }
                  ]
                },"purchase_return_lines": {
                  Row: {
                    "batch_id": string,"id": string,"qty": number,"return_id": string,"unit_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"id"?: string,"qty": number,"return_id": string,"unit_cost": number
                  }
                  Update: {
                    "batch_id"?: string,"id"?: string,"qty"?: number,"return_id"?: string,"unit_cost"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_return_lines_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_return_lines_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "v_batch_costs"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "purchase_return_lines_return_id_fkey"
      columns: ["return_id"]
isOneToOne: false
      referencedRelation: "purchase_returns"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_returns": {
                  Row: {
                    "branch_id": string,"created_at": string,"created_by": string,"id": string,"invoice_id": string | null,"org_id": string,"reason": string,"return_number": string,"supplier_id": string,"total_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"created_at"?: string,"created_by": string,"id"?: string,"invoice_id"?: string | null,"org_id": string,"reason": string,"return_number": string,"supplier_id": string,"total_cost"?: number
                  }
                  Update: {
                    "branch_id"?: string,"created_at"?: string,"created_by"?: string,"id"?: string,"invoice_id"?: string | null,"org_id"?: string,"reason"?: string,"return_number"?: string,"supplier_id"?: string,"total_cost"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_returns_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_returns_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "purchase_returns_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_returns_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "supplier_invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_returns_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_returns_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_returns_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "v_supplier_balances"
      referencedColumns: ["supplier_id"]
    }
                  ]
                },"refund_items": {
                  Row: {
                    "amount": number,"base_qty": number,"cost_total": number,"id": string,"refund_id": string,"sale_item_id": string,"tax_amount": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"base_qty": number,"cost_total"?: number,"id"?: string,"refund_id": string,"sale_item_id": string,"tax_amount"?: number
                  }
                  Update: {
                    "amount"?: number,"base_qty"?: number,"cost_total"?: number,"id"?: string,"refund_id"?: string,"sale_item_id"?: string,"tax_amount"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "refund_items_refund_id_fkey"
      columns: ["refund_id"]
isOneToOne: false
      referencedRelation: "refunds"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refund_items_sale_item_id_fkey"
      columns: ["sale_item_id"]
isOneToOne: false
      referencedRelation: "sale_items"
      referencedColumns: ["id"]
    }
                  ]
                },"refunds": {
                  Row: {
                    "branch_id": string,"cash_session_id": string | null,"client_refund_id": string,"created_at": string,"created_by": string,"id": string,"kind": string,"org_id": string,"payment_method_id": string,"reason": string,"refund_number": string,"sale_id": string,"tax_total": number,"total": number
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"cash_session_id"?: string | null,"client_refund_id": string,"created_at"?: string,"created_by": string,"id"?: string,"kind": string,"org_id": string,"payment_method_id": string,"reason": string,"refund_number": string,"sale_id": string,"tax_total"?: number,"total": number
                  }
                  Update: {
                    "branch_id"?: string,"cash_session_id"?: string | null,"client_refund_id"?: string,"created_at"?: string,"created_by"?: string,"id"?: string,"kind"?: string,"org_id"?: string,"payment_method_id"?: string,"reason"?: string,"refund_number"?: string,"sale_id"?: string,"tax_total"?: number,"total"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "refunds_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "refunds_cash_session_id_fkey"
      columns: ["cash_session_id"]
isOneToOne: false
      referencedRelation: "cash_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_payment_method_id_fkey"
      columns: ["payment_method_id"]
isOneToOne: false
      referencedRelation: "payment_methods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    }
                  ]
                },"regulatory_requirements": {
                  Row: {
                    "classification": string,"code": string,"created_at": string,"description": string,"id": string,"org_id": string,"source_reference": string | null,"title": string,"updated_at": string,"verified_at": string | null,"verified_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "classification": string,"code": string,"created_at"?: string,"description": string,"id"?: string,"org_id": string,"source_reference"?: string | null,"title": string,"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Update: {
                    "classification"?: string,"code"?: string,"created_at"?: string,"description"?: string,"id"?: string,"org_id"?: string,"source_reference"?: string | null,"title"?: string,"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "regulatory_requirements_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "regulatory_requirements_verified_by_fkey_profile"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"role_permissions": {
                  Row: {
                    "permission_code": string,"role_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "permission_code": string,"role_id": string
                  }
                  Update: {
                    "permission_code"?: string,"role_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_code_fkey"
      columns: ["permission_code"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "role_permissions_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"role_template_permissions": {
                  Row: {
                    "permission_code": string,"template_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "permission_code": string,"template_code": string
                  }
                  Update: {
                    "permission_code"?: string,"template_code"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_template_permissions_permission_code_fkey"
      columns: ["permission_code"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "role_template_permissions_template_code_fkey"
      columns: ["template_code"]
isOneToOne: false
      referencedRelation: "role_templates"
      referencedColumns: ["code"]
    }
                  ]
                },"role_templates": {
                  Row: {
                    "code": string,"description": string,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description": string,"name": string,"sort_order"?: number
                  }
                  Update: {
                    "code"?: string,"description"?: string,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"roles": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"is_system": boolean,"name": string,"org_id": string,"template_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_system"?: boolean,"name": string,"org_id": string,"template_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_system"?: boolean,"name"?: string,"org_id"?: string,"template_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roles_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"sale_item_allocations": {
                  Row: {
                    "batch_id": string | null,"batch_number": string | null,"branch_id": string,"cost_total": number,"id": string,"org_id": string,"qty": number,"qty_returned": number,"sale_id": string,"sale_item_id": string,"unit_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id"?: string | null,"batch_number"?: string | null,"branch_id": string,"cost_total": number,"id"?: string,"org_id": string,"qty": number,"qty_returned"?: number,"sale_id": string,"sale_item_id": string,"unit_cost": number
                  }
                  Update: {
                    "batch_id"?: string | null,"batch_number"?: string | null,"branch_id"?: string,"cost_total"?: number,"id"?: string,"org_id"?: string,"qty"?: number,"qty_returned"?: number,"sale_id"?: string,"sale_item_id"?: string,"unit_cost"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_item_allocations_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_item_allocations_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "v_batch_costs"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "sale_item_allocations_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_item_allocations_sale_item_id_fkey"
      columns: ["sale_item_id"]
isOneToOne: false
      referencedRelation: "sale_items"
      referencedColumns: ["id"]
    }
                  ]
                },"sale_items": {
                  Row: {
                    "base_qty": number,"branch_id": string,"discount_amount": number,"id": string,"line_no": number,"line_total": number,"list_unit_price": number,"org_id": string,"prescription_item_id": string | null,"price_overridden": boolean,"product_id": string,"product_name": string,"qty_refunded": number,"quantity": number,"sale_id": string,"tax_amount": number,"tax_inclusive": boolean,"tax_rate_pct": number,"unit_factor": number,"unit_id": string | null,"unit_name": string,"unit_price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "base_qty": number,"branch_id": string,"discount_amount"?: number,"id"?: string,"line_no": number,"line_total": number,"list_unit_price": number,"org_id": string,"prescription_item_id"?: string | null,"price_overridden"?: boolean,"product_id": string,"product_name": string,"qty_refunded"?: number,"quantity": number,"sale_id": string,"tax_amount"?: number,"tax_inclusive"?: boolean,"tax_rate_pct"?: number,"unit_factor": number,"unit_id"?: string | null,"unit_name": string,"unit_price": number
                  }
                  Update: {
                    "base_qty"?: number,"branch_id"?: string,"discount_amount"?: number,"id"?: string,"line_no"?: number,"line_total"?: number,"list_unit_price"?: number,"org_id"?: string,"prescription_item_id"?: string | null,"price_overridden"?: boolean,"product_id"?: string,"product_name"?: string,"qty_refunded"?: number,"quantity"?: number,"sale_id"?: string,"tax_amount"?: number,"tax_inclusive"?: boolean,"tax_rate_pct"?: number,"unit_factor"?: number,"unit_id"?: string | null,"unit_name"?: string,"unit_price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "sale_items_rx_fk"
      columns: ["prescription_item_id"]
isOneToOne: false
      referencedRelation: "prescription_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_items_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_items_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "product_units"
      referencedColumns: ["id"]
    }
                  ]
                },"sales": {
                  Row: {
                    "amount_tendered": number,"branch_id": string,"cash_session_id": string | null,"cashier_id": string,"change_given": number,"client_txn_id": string,"created_at": string,"customer_id": string | null,"device_id": string | null,"discount_total": number,"has_sync_conflict": boolean,"id": string,"notes": string | null,"org_id": string,"origin": string,"refunded_total": number,"sale_number": string,"sold_at": string,"status": Database["public"]['Enums']["sale_status"],"subtotal": number,"synced_at": string | null,"tax_total": number,"total": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_tendered"?: number,"branch_id": string,"cash_session_id"?: string | null,"cashier_id": string,"change_given"?: number,"client_txn_id": string,"created_at"?: string,"customer_id"?: string | null,"device_id"?: string | null,"discount_total"?: number,"has_sync_conflict"?: boolean,"id"?: string,"notes"?: string | null,"org_id": string,"origin"?: string,"refunded_total"?: number,"sale_number": string,"sold_at"?: string,"status"?: Database["public"]['Enums']["sale_status"],"subtotal": number,"synced_at"?: string | null,"tax_total"?: number,"total": number
                  }
                  Update: {
                    "amount_tendered"?: number,"branch_id"?: string,"cash_session_id"?: string | null,"cashier_id"?: string,"change_given"?: number,"client_txn_id"?: string,"created_at"?: string,"customer_id"?: string | null,"device_id"?: string | null,"discount_total"?: number,"has_sync_conflict"?: boolean,"id"?: string,"notes"?: string | null,"org_id"?: string,"origin"?: string,"refunded_total"?: number,"sale_number"?: string,"sold_at"?: string,"status"?: Database["public"]['Enums']["sale_status"],"subtotal"?: number,"synced_at"?: string | null,"tax_total"?: number,"total"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "sales_cash_session_id_fkey"
      columns: ["cash_session_id"]
isOneToOne: false
      referencedRelation: "cash_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_cashier_id_fkey_profile"
      columns: ["cashier_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_customer_balances"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "sales_device_id_fkey"
      columns: ["device_id"]
isOneToOne: false
      referencedRelation: "devices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"sms_messages": {
                  Row: {
                    "attempts": number,"billed_to": string,"body": string,"claimed_at": string | null,"cost": string | null,"created_at": string,"created_by": string | null,"dedupe_key": string | null,"delivered_at": string | null,"error": string | null,"id": string,"kind": string,"not_before": string,"org_id": string | null,"parts": number,"phone": string,"provider": string,"provider_message_id": string | null,"provider_status": string | null,"recipient_user_id": string | null,"sent_at": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"billed_to"?: string,"body": string,"claimed_at"?: string | null,"cost"?: string | null,"created_at"?: string,"created_by"?: string | null,"dedupe_key"?: string | null,"delivered_at"?: string | null,"error"?: string | null,"id"?: string,"kind": string,"not_before"?: string,"org_id"?: string | null,"parts": number,"phone": string,"provider"?: string,"provider_message_id"?: string | null,"provider_status"?: string | null,"recipient_user_id"?: string | null,"sent_at"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"billed_to"?: string,"body"?: string,"claimed_at"?: string | null,"cost"?: string | null,"created_at"?: string,"created_by"?: string | null,"dedupe_key"?: string | null,"delivered_at"?: string | null,"error"?: string | null,"id"?: string,"kind"?: string,"not_before"?: string,"org_id"?: string | null,"parts"?: number,"phone"?: string,"provider"?: string,"provider_message_id"?: string | null,"provider_status"?: string | null,"recipient_user_id"?: string | null,"sent_at"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sms_messages_created_by_profile_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sms_messages_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sms_messages_recipient_profile_fkey"
      columns: ["recipient_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sms_opt_outs": {
                  Row: {
                    "action": string,"created_at": string,"id": string,"message": string | null,"org_id": string | null,"phone": string,"provider_message_id": string | null,"source": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"id"?: string,"message"?: string | null,"org_id"?: string | null,"phone": string,"provider_message_id"?: string | null,"source": string
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"id"?: string,"message"?: string | null,"org_id"?: string | null,"phone"?: string,"provider_message_id"?: string | null,"source"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sms_opt_outs_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_credentials": {
                  Row: {
                    "created_at": string,"failed_attempts": number,"last_login_at": string | null,"locked_until": string | null,"login_email": string,"org_id": string,"pin_hash": string,"pin_set_at": string,"pin_set_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"failed_attempts"?: number,"last_login_at"?: string | null,"locked_until"?: string | null,"login_email": string,"org_id": string,"pin_hash": string,"pin_set_at"?: string,"pin_set_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"failed_attempts"?: number,"last_login_at"?: string | null,"locked_until"?: string | null,"login_email"?: string,"org_id"?: string,"pin_hash"?: string,"pin_set_at"?: string,"pin_set_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_credentials_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_credentials_pin_set_by_profile_fk"
      columns: ["pin_set_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_credentials_user_profile_fk"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"branch_id": string | null,"created_at": string,"email": string,"expires_at": string,"full_name": string,"id": string,"invited_by": string | null,"org_id": string,"role_ids": (string)[],"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"branch_id"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"full_name"?: string,"id"?: string,"invited_by"?: string | null,"org_id": string,"role_ids"?: (string)[],"status"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"branch_id"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"full_name"?: string,"id"?: string,"invited_by"?: string | null,"org_id"?: string,"role_ids"?: (string)[],"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_invitations_accepted_by_fkey_profile"
      columns: ["accepted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_invitations_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_invitations_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "staff_invitations_invited_by_fkey_profile"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_invitations_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_adjustment_lines": {
                  Row: {
                    "adjustment_id": string,"batch_id": string,"id": string,"note": string | null,"qty_change": number,"reason_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "adjustment_id": string,"batch_id": string,"id"?: string,"note"?: string | null,"qty_change": number,"reason_code": string
                  }
                  Update: {
                    "adjustment_id"?: string,"batch_id"?: string,"id"?: string,"note"?: string | null,"qty_change"?: number,"reason_code"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_adjustment_lines_adjustment_id_fkey"
      columns: ["adjustment_id"]
isOneToOne: false
      referencedRelation: "stock_adjustments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_adjustment_lines_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_adjustment_lines_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "v_batch_costs"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "stock_adjustment_lines_reason_code_fkey"
      columns: ["reason_code"]
isOneToOne: false
      referencedRelation: "adjustment_reasons"
      referencedColumns: ["code"]
    }
                  ]
                },"stock_adjustments": {
                  Row: {
                    "adjustment_number": string,"branch_id": string,"decided_at": string | null,"decided_by": string | null,"decision_notes": string | null,"id": string,"notes": string | null,"org_id": string,"requested_at": string,"requested_by": string,"status": Database["public"]['Enums']["approval_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "adjustment_number": string,"branch_id": string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_notes"?: string | null,"id"?: string,"notes"?: string | null,"org_id": string,"requested_at"?: string,"requested_by": string,"status"?: Database["public"]['Enums']["approval_status"]
                  }
                  Update: {
                    "adjustment_number"?: string,"branch_id"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_notes"?: string | null,"id"?: string,"notes"?: string | null,"org_id"?: string,"requested_at"?: string,"requested_by"?: string,"status"?: Database["public"]['Enums']["approval_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_adjustments_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_adjustments_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "stock_adjustments_decided_by_fkey_profile"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_adjustments_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_adjustments_requested_by_fkey_profile"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_movements": {
                  Row: {
                    "balance_after": number,"batch_id": string,"branch_id": string,"created_at": string,"created_by": string | null,"device_id": string | null,"id": number,"movement_type": Database["public"]['Enums']["movement_type"],"occurred_at": string,"org_id": string,"product_id": string,"qty_change": number,"reason": string | null,"reference_id": string | null,"reference_type": string,"unit_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "balance_after"?: number,"batch_id": string,"branch_id": string,"created_at"?: string,"created_by"?: string | null,"device_id"?: string | null,"id"?: never,"movement_type": Database["public"]['Enums']["movement_type"],"occurred_at"?: string,"org_id": string,"product_id": string,"qty_change": number,"reason"?: string | null,"reference_id"?: string | null,"reference_type": string,"unit_cost": number
                  }
                  Update: {
                    "balance_after"?: number,"batch_id"?: string,"branch_id"?: string,"created_at"?: string,"created_by"?: string | null,"device_id"?: string | null,"id"?: never,"movement_type"?: Database["public"]['Enums']["movement_type"],"occurred_at"?: string,"org_id"?: string,"product_id"?: string,"qty_change"?: number,"reason"?: string | null,"reference_id"?: string | null,"reference_type"?: string,"unit_cost"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_movements_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "v_batch_costs"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "stock_movements_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "stock_movements_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_device_id_fkey"
      columns: ["device_id"]
isOneToOne: false
      referencedRelation: "devices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    }
                  ]
                },"stock_transfer_items": {
                  Row: {
                    "destination_batch_id": string | null,"id": string,"qty_dispatched": number,"qty_received": number | null,"source_batch_id": string,"transfer_id": string,"transfer_line_id": string,"unit_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "destination_batch_id"?: string | null,"id"?: string,"qty_dispatched": number,"qty_received"?: number | null,"source_batch_id": string,"transfer_id": string,"transfer_line_id": string,"unit_cost": number
                  }
                  Update: {
                    "destination_batch_id"?: string | null,"id"?: string,"qty_dispatched"?: number,"qty_received"?: number | null,"source_batch_id"?: string,"transfer_id"?: string,"transfer_line_id"?: string,"unit_cost"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_transfer_items_destination_batch_id_fkey"
      columns: ["destination_batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfer_items_destination_batch_id_fkey"
      columns: ["destination_batch_id"]
isOneToOne: false
      referencedRelation: "v_batch_costs"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "stock_transfer_items_source_batch_id_fkey"
      columns: ["source_batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfer_items_source_batch_id_fkey"
      columns: ["source_batch_id"]
isOneToOne: false
      referencedRelation: "v_batch_costs"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "stock_transfer_items_transfer_id_fkey"
      columns: ["transfer_id"]
isOneToOne: false
      referencedRelation: "stock_transfers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfer_items_transfer_line_id_fkey"
      columns: ["transfer_line_id"]
isOneToOne: false
      referencedRelation: "stock_transfer_lines"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_transfer_lines": {
                  Row: {
                    "id": string,"product_id": string,"qty_requested": number,"transfer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"product_id": string,"qty_requested": number,"transfer_id": string
                  }
                  Update: {
                    "id"?: string,"product_id"?: string,"qty_requested"?: number,"transfer_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_transfer_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfer_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_transfer_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_transfer_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_transfer_lines_transfer_id_fkey"
      columns: ["transfer_id"]
isOneToOne: false
      referencedRelation: "stock_transfers"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_transfers": {
                  Row: {
                    "created_at": string,"created_by": string,"dispatched_at": string | null,"dispatched_by": string | null,"from_branch_id": string,"id": string,"notes": string | null,"org_id": string,"received_at": string | null,"received_by": string | null,"status": Database["public"]['Enums']["transfer_status"],"to_branch_id": string,"transfer_number": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"dispatched_at"?: string | null,"dispatched_by"?: string | null,"from_branch_id": string,"id"?: string,"notes"?: string | null,"org_id": string,"received_at"?: string | null,"received_by"?: string | null,"status"?: Database["public"]['Enums']["transfer_status"],"to_branch_id": string,"transfer_number": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"dispatched_at"?: string | null,"dispatched_by"?: string | null,"from_branch_id"?: string,"id"?: string,"notes"?: string | null,"org_id"?: string,"received_at"?: string | null,"received_by"?: string | null,"status"?: Database["public"]['Enums']["transfer_status"],"to_branch_id"?: string,"transfer_number"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_transfers_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_dispatched_by_fkey_profile"
      columns: ["dispatched_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_from_branch_id_fkey"
      columns: ["from_branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_from_branch_id_fkey"
      columns: ["from_branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "stock_transfers_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_received_by_fkey_profile"
      columns: ["received_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_to_branch_id_fkey"
      columns: ["to_branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_to_branch_id_fkey"
      columns: ["to_branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    }
                  ]
                },"stocktake_lines": {
                  Row: {
                    "batch_id": string,"counted_at": string | null,"counted_by": string | null,"counted_qty": number | null,"expected_qty": number,"id": string,"note": string | null,"product_id": string,"stocktake_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"counted_at"?: string | null,"counted_by"?: string | null,"counted_qty"?: number | null,"expected_qty": number,"id"?: string,"note"?: string | null,"product_id": string,"stocktake_id": string
                  }
                  Update: {
                    "batch_id"?: string,"counted_at"?: string | null,"counted_by"?: string | null,"counted_qty"?: number | null,"expected_qty"?: number,"id"?: string,"note"?: string | null,"product_id"?: string,"stocktake_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stocktake_lines_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stocktake_lines_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "v_batch_costs"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "stocktake_lines_counted_by_fkey_profile"
      columns: ["counted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stocktake_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stocktake_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stocktake_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stocktake_lines_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stocktake_lines_stocktake_id_fkey"
      columns: ["stocktake_id"]
isOneToOne: false
      referencedRelation: "stocktakes"
      referencedColumns: ["id"]
    }
                  ]
                },"stocktakes": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"branch_id": string,"category_id": string | null,"id": string,"notes": string | null,"org_id": string,"started_at": string,"started_by": string,"status": Database["public"]['Enums']["stocktake_status"],"stocktake_number": string,"submitted_at": string | null,"submitted_by": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"branch_id": string,"category_id"?: string | null,"id"?: string,"notes"?: string | null,"org_id": string,"started_at"?: string,"started_by": string,"status"?: Database["public"]['Enums']["stocktake_status"],"stocktake_number": string,"submitted_at"?: string | null,"submitted_by"?: string | null,"title": string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"branch_id"?: string,"category_id"?: string | null,"id"?: string,"notes"?: string | null,"org_id"?: string,"started_at"?: string,"started_by"?: string,"status"?: Database["public"]['Enums']["stocktake_status"],"stocktake_number"?: string,"submitted_at"?: string | null,"submitted_by"?: string | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stocktakes_approved_by_fkey_profile"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stocktakes_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stocktakes_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "stocktakes_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stocktakes_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stocktakes_started_by_fkey_profile"
      columns: ["started_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stocktakes_submitted_by_fkey_profile"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_contacts": {
                  Row: {
                    "created_at": string,"email": string | null,"id": string,"name": string,"org_id": string,"phone": string | null,"role": string | null,"supplier_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"id"?: string,"name": string,"org_id": string,"phone"?: string | null,"role"?: string | null,"supplier_id": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"id"?: string,"name"?: string,"org_id"?: string,"phone"?: string | null,"role"?: string | null,"supplier_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_contacts_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_contacts_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_contacts_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "v_supplier_balances"
      referencedColumns: ["supplier_id"]
    }
                  ]
                },"supplier_invoices": {
                  Row: {
                    "amount": number,"amount_credited": number,"amount_paid": number,"branch_id": string,"created_at": string,"due_date": string,"goods_receipt_id": string | null,"id": string,"invoice_date": string,"invoice_number": string | null,"org_id": string,"status": string,"supplier_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"amount_credited"?: number,"amount_paid"?: number,"branch_id": string,"created_at"?: string,"due_date": string,"goods_receipt_id"?: string | null,"id"?: string,"invoice_date": string,"invoice_number"?: string | null,"org_id": string,"status"?: string,"supplier_id": string
                  }
                  Update: {
                    "amount"?: number,"amount_credited"?: number,"amount_paid"?: number,"branch_id"?: string,"created_at"?: string,"due_date"?: string,"goods_receipt_id"?: string | null,"id"?: string,"invoice_date"?: string,"invoice_number"?: string | null,"org_id"?: string,"status"?: string,"supplier_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_invoices_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_invoices_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "supplier_invoices_goods_receipt_id_fkey"
      columns: ["goods_receipt_id"]
isOneToOne: false
      referencedRelation: "goods_receipts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_invoices_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_invoices_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_invoices_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "v_supplier_balances"
      referencedColumns: ["supplier_id"]
    }
                  ]
                },"supplier_payments": {
                  Row: {
                    "amount": number,"branch_id": string,"created_at": string,"created_by": string,"id": string,"invoice_id": string | null,"notes": string | null,"org_id": string,"payment_date": string,"payment_method_id": string,"payment_number": string,"reference": string | null,"supplier_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"branch_id": string,"created_at"?: string,"created_by": string,"id"?: string,"invoice_id"?: string | null,"notes"?: string | null,"org_id": string,"payment_date": string,"payment_method_id": string,"payment_number": string,"reference"?: string | null,"supplier_id": string
                  }
                  Update: {
                    "amount"?: number,"branch_id"?: string,"created_at"?: string,"created_by"?: string,"id"?: string,"invoice_id"?: string | null,"notes"?: string | null,"org_id"?: string,"payment_date"?: string,"payment_method_id"?: string,"payment_number"?: string,"reference"?: string | null,"supplier_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_payments_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_payments_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "supplier_payments_created_by_fkey_profile"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_payments_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "supplier_invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_payments_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_payments_payment_method_id_fkey"
      columns: ["payment_method_id"]
isOneToOne: false
      referencedRelation: "payment_methods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_payments_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_payments_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "v_supplier_balances"
      referencedColumns: ["supplier_id"]
    }
                  ]
                },"suppliers": {
                  Row: {
                    "address": string | null,"code": string | null,"contact_person": string | null,"created_at": string,"email": string | null,"id": string,"license_number": string | null,"name": string,"notes": string | null,"org_id": string,"payment_terms_days": number,"phone": string | null,"status": Database["public"]['Enums']["record_status"],"tax_identification_number": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"code"?: string | null,"contact_person"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"license_number"?: string | null,"name": string,"notes"?: string | null,"org_id": string,"payment_terms_days"?: number,"phone"?: string | null,"status"?: Database["public"]['Enums']["record_status"],"tax_identification_number"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"code"?: string | null,"contact_person"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"license_number"?: string | null,"name"?: string,"notes"?: string | null,"org_id"?: string,"payment_terms_days"?: number,"phone"?: string | null,"status"?: Database["public"]['Enums']["record_status"],"tax_identification_number"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "suppliers_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"support_attachments": {
                  Row: {
                    "content_type": string,"created_at": string,"file_name": string,"id": string,"path": string,"size_bytes": number,"ticket_id": string,"uploaded_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_type": string,"created_at"?: string,"file_name": string,"id"?: string,"path": string,"size_bytes": number,"ticket_id": string,"uploaded_by": string
                  }
                  Update: {
                    "content_type"?: string,"created_at"?: string,"file_name"?: string,"id"?: string,"path"?: string,"size_bytes"?: number,"ticket_id"?: string,"uploaded_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_attachments_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "support_tickets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_attachments_uploaded_by_profile_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"support_ticket_messages": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"from_support": boolean,"id": string,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"body": string,"created_at"?: string,"from_support"?: boolean,"id"?: string,"ticket_id": string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"from_support"?: boolean,"id"?: string,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_ticket_messages_author_profile_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_ticket_messages_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "support_tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"support_tickets": {
                  Row: {
                    "actual": string | null,"branch_id": string | null,"category": string,"client_ticket_id": string,"consented_at": string,"contact_preference": string,"created_at": string,"created_by": string,"description": string,"diagnostics": NonNullable<Json>,"expected": string | null,"id": string,"kind": string,"module": string | null,"org_id": string,"reference": string,"resolved_at": string | null,"status": string,"subject": string,"trying_to": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actual"?: string | null,"branch_id"?: string | null,"category": string,"client_ticket_id": string,"consented_at": string,"contact_preference"?: string,"created_at"?: string,"created_by": string,"description": string,"diagnostics"?: NonNullable<Json>,"expected"?: string | null,"id"?: string,"kind": string,"module"?: string | null,"org_id": string,"reference": string,"resolved_at"?: string | null,"status"?: string,"subject": string,"trying_to"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "actual"?: string | null,"branch_id"?: string | null,"category"?: string,"client_ticket_id"?: string,"consented_at"?: string,"contact_preference"?: string,"created_at"?: string,"created_by"?: string,"description"?: string,"diagnostics"?: NonNullable<Json>,"expected"?: string | null,"id"?: string,"kind"?: string,"module"?: string | null,"org_id"?: string,"reference"?: string,"resolved_at"?: string | null,"status"?: string,"subject"?: string,"trying_to"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_tickets_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_tickets_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "support_tickets_created_by_profile_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_tickets_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"sync_conflicts": {
                  Row: {
                    "branch_id": string,"created_at": string,"details": NonNullable<Json>,"device_id": string | null,"id": string,"kind": string,"org_id": string,"resolution_notes": string | null,"resolved_at": string | null,"resolved_by": string | null,"sale_id": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"created_at"?: string,"details"?: NonNullable<Json>,"device_id"?: string | null,"id"?: string,"kind": string,"org_id": string,"resolution_notes"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"sale_id"?: string | null,"status"?: string
                  }
                  Update: {
                    "branch_id"?: string,"created_at"?: string,"details"?: NonNullable<Json>,"device_id"?: string | null,"id"?: string,"kind"?: string,"org_id"?: string,"resolution_notes"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"sale_id"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sync_conflicts_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sync_conflicts_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "sync_conflicts_device_id_fkey"
      columns: ["device_id"]
isOneToOne: false
      referencedRelation: "devices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sync_conflicts_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sync_conflicts_resolved_by_fkey_profile"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sync_conflicts_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    }
                  ]
                },"sync_operations": {
                  Row: {
                    "device_id": string,"error": string | null,"id": string,"op_id": string,"op_type": string,"org_id": string,"received_at": string,"result": Json | null,"status": string,"submitted_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "device_id": string,"error"?: string | null,"id"?: string,"op_id": string,"op_type": string,"org_id": string,"received_at"?: string,"result"?: Json | null,"status": string,"submitted_by"?: string | null
                  }
                  Update: {
                    "device_id"?: string,"error"?: string | null,"id"?: string,"op_id"?: string,"op_type"?: string,"org_id"?: string,"received_at"?: string,"result"?: Json | null,"status"?: string,"submitted_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sync_operations_device_id_fkey"
      columns: ["device_id"]
isOneToOne: false
      referencedRelation: "devices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sync_operations_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sync_operations_submitted_by_fkey_profile"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tax_rates": {
                  Row: {
                    "created_at": string,"id": string,"is_inclusive": boolean,"name": string,"org_id": string,"rate_pct": number,"status": Database["public"]['Enums']["record_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_inclusive"?: boolean,"name": string,"org_id": string,"rate_pct": number,"status"?: Database["public"]['Enums']["record_status"]
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_inclusive"?: boolean,"name"?: string,"org_id"?: string,"rate_pct"?: number,"status"?: Database["public"]['Enums']["record_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "tax_rates_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "branch_id": string | null,"created_at": string,"granted_by": string | null,"id": string,"org_id": string,"role_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id"?: string | null,"created_at"?: string,"granted_by"?: string | null,"id"?: string,"org_id": string,"role_id": string,"user_id": string
                  }
                  Update: {
                    "branch_id"?: string | null,"created_at"?: string,"granted_by"?: string | null,"id"?: string,"org_id"?: string,"role_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_roles_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_roles_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "user_roles_granted_by_fkey_profile"
      columns: ["granted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_roles_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_roles_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_roles_user_id_fkey_profile"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "v_batch_costs": {
                  Row: {
                    "batch_id": string,"branch_id": string,"org_id": string,"product_id": string,"stock_value": number | null,"unit_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                           "batch_id"?: string | null,"branch_id"?: string | null,"org_id"?: string | null,"product_id"?: string | null,"stock_value"?: never,"unit_cost"?: number | null
                         }
                        Update: {
                           "batch_id"?: string | null,"branch_id"?: string | null,"org_id"?: string | null,"product_id"?: string | null,"stock_value"?: never,"unit_cost"?: number | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "batches_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "batches_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "batches_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_costs"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_stock_levels"
      referencedColumns: ["product_id"]
    }
                  ]
                },"v_branch_stock": {
                  Row: {
                    "base_unit": string,"branch_id": string,"category_id": string | null,"generic_name": string | null,"name": string,"next_expiry": string | null,"org_id": string,"prescription_class": Database["public"]['Enums']["prescription_class"],"product_id": string,"qty_expired": number | null,"qty_restricted": number | null,"qty_sellable": number | null,"reorder_level": number,"selling_price": number,"sku": string,"strength": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"v_customer_balances": {
                  Row: {
                    "balance": number | null,"credit_limit": number,"customer_id": string,"full_name": string,"org_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "customers_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"v_movement_costs": {
                  Row: {
                    "branch_id": string,"movement_id": number,"org_id": string,"unit_cost": number,"value_change": number | null
                  }
                  ComputedFields: never
                  Insert: {
                           "branch_id"?: string | null,"movement_id"?: number | null,"org_id"?: string | null,"unit_cost"?: number | null,"value_change"?: never
                         }
                        Update: {
                           "branch_id"?: string | null,"movement_id"?: number | null,"org_id"?: string | null,"unit_cost"?: number | null,"value_change"?: never
                         }
                        Relationships: [
                    {
      foreignKeyName: "stock_movements_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "stock_movements_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"v_product_costs": {
                  Row: {
                    "default_purchase_price": number | null,"org_id": string,"product_id": string
                  }
                  ComputedFields: never
                  Insert: {
                           "default_purchase_price"?: number | null,"org_id"?: string | null,"product_id"?: string | null
                         }
                        Update: {
                           "default_purchase_price"?: number | null,"org_id"?: string | null,"product_id"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "products_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"v_stock_levels": {
                  Row: {
                    "base_unit": string,"branch_id": string,"category_id": string | null,"generic_name": string | null,"name": string,"next_expiry": string | null,"org_id": string,"product_id": string,"qty_expired": number | null,"qty_restricted": number | null,"qty_sellable": number | null,"qty_total": number | null,"reorder_level": number,"sku": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "batches_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "batches_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "v_branch_stock"
      referencedColumns: ["branch_id"]
    },{
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"v_supplier_balances": {
                  Row: {
                    "balance_due": number | null,"name": string,"oldest_due_date": string | null,"org_id": string,"supplier_id": string,"total_invoiced": number | null,"total_paid": number | null,"total_returned": number | null
                  }
                  ComputedFields: never
                  Insert: {
                           "balance_due"?: never,"name"?: string | null,"oldest_due_date"?: never,"org_id"?: string | null,"supplier_id"?: string | null,"total_invoiced"?: never,"total_paid"?: never,"total_returned"?: never
                         }
                        Update: {
                           "balance_due"?: never,"name"?: string | null,"oldest_due_date"?: never,"org_id"?: string | null,"supplier_id"?: string | null,"total_invoiced"?: never,"total_paid"?: never,"total_returned"?: never
                         }
                        Relationships: [
                    {
      foreignKeyName: "suppliers_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "accept_pending_invitations":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"add_support_attachment":
{ Args: { "p_file_name": string,"p_path": string,"p_ticket": string }; Returns: Json
                           },
"approve_stocktake":
{ Args: { "p_id": string }; Returns: undefined
                           },
"bulk_adjust_prices":
{ Args: { "p_category"?: string,"p_org": string,"p_pct": number,"p_product_ids": (string)[],"p_request_id": string }; Returns: Json
                           },
"business_report":
{ Args: { "p_branch": string,"p_from": string,"p_org": string,"p_to": string }; Returns: Json
                           },
"cancel_goods_receipt":
{ Args: { "p_id": string }; Returns: undefined
                           },
"cancel_purchase_order":
{ Args: { "p_id": string,"p_reason": string }; Returns: undefined
                           },
"cancel_stock_transfer":
{ Args: { "p_id": string }; Returns: undefined
                           },
"cancel_stocktake":
{ Args: { "p_id": string }; Returns: undefined
                           },
"claim_daily_report_run":
{ Args: { "p_id": string }; Returns: {
              "attempts": number,
"created_at": string,
"error": string | null,
"id": string,
"kind": string,
"org_id": string,
"payload": NonNullable<Json>,
"recipients": (string)[],
"report_date": string,
"requested_by": string | null,
"requested_by_profile": string | null,
"sent_at": string | null,
"status": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "daily_report_runs"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_due_daily_reports":
{ Args: Record<PropertyKey, never>; Returns: {
              "attempts": number,
"created_at": string,
"error": string | null,
"id": string,
"kind": string,
"org_id": string,
"payload": NonNullable<Json>,
"recipients": (string)[],
"report_date": string,
"requested_by": string | null,
"requested_by_profile": string | null,
"sent_at": string | null,
"status": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "daily_report_runs"
        isOneToOne: false
        isSetofReturn: true
      } },
"close_cash_session":
{ Args: { "p_counted_cash": number,"p_notes"?: string,"p_session": string }; Returns: Json
                           },
"close_prescription":
{ Args: { "p_cancel": boolean,"p_id": string,"p_reason": string }; Returns: undefined
                           },
"complete_daily_report_run":
{ Args: { "p_error"?: string,"p_id": string,"p_status": string }; Returns: undefined
                           },
"complete_onboarding":
{ Args: { "p_org": string }; Returns: undefined
                           },
"complete_sale":
{ Args: { "p": Json }; Returns: Json
                           },
"create_organisation":
{ Args: { "p_address"?: string,"p_branch_code": string,"p_branch_name": string,"p_country_code"?: string,"p_currency_code"?: string,"p_email"?: string,"p_name": string,"p_phone"?: string,"p_timezone"?: string }; Returns: string
                           },
"create_prescription":
{ Args: { "p": Json }; Returns: string
                           },
"create_product":
{ Args: { "p_org": string,"p_product": Json,"p_units"?: Json }; Returns: string
                           },
"create_product_with_stock":
{ Args: { "p_org": string,"p_product": Json,"p_stock"?: Json,"p_units"?: Json }; Returns: string
                           },
"create_purchase_return":
{ Args: { "p_branch": string,"p_invoice"?: string,"p_lines": Json,"p_reason": string,"p_supplier": string }; Returns: string
                           },
"create_staff_invitation":
{ Args: { "p_branch"?: string,"p_email": string,"p_full_name": string,"p_org": string,"p_role_ids": (string)[] }; Returns: string
                           },
"create_stock_transfer":
{ Args: { "p_from": string,"p_lines": Json,"p_notes": string,"p_to": string }; Returns: string
                           },
"daily_report":
{ Args: { "p_date": string,"p_org": string }; Returns: Json
                           },
"daily_report_sms_preview":
{ Args: { "p_date"?: string,"p_org": string }; Returns: Json
                           },
"dashboard_summary":
{ Args: { "p_branch": string,"p_from": string,"p_org": string,"p_to": string }; Returns: Json
                           },
"decide_purchase_order":
{ Args: { "p_approve": boolean,"p_id": string,"p_notes"?: string }; Returns: undefined
                           },
"decide_stock_adjustment":
{ Args: { "p_approve": boolean,"p_id": string,"p_notes"?: string }; Returns: undefined
                           },
"dispatch_stock_transfer":
{ Args: { "p_id": string }; Returns: undefined
                           },
"dispose_stock":
{ Args: { "p_authority_reference"?: string,"p_batch": string,"p_method": string,"p_qty": number,"p_reason": string,"p_witness"?: string }; Returns: string
                           },
"edit_product_stock":
{ Args: { "p_add"?: Json,"p_batches"?: Json,"p_note"?: string,"p_product": string }; Returns: Json
                           },
"ensure_cash_session":
{ Args: { "p_branch": string,"p_device"?: string }; Returns: Json
                           },
"ensure_pos_device":
{ Args: { "p_branch": string,"p_device"?: string,"p_name"?: string,"p_platform": Database["public"]['Enums']["device_platform"],"p_user_agent"?: string }; Returns: {
              "branch_id": string,
"code": string,
"created_at": string,
"id": string,
"last_seen_at": string | null,
"last_sync_at": string | null,
"name": string,
"offline_allocation_pct": number,
"org_id": string,
"platform": Database["public"]['Enums']["device_platform"],
"registered_by": string | null,
"revoked_at": string | null,
"status": Database["public"]['Enums']["device_status"],
"user_agent": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "devices"
        isOneToOne: true
        isSetofReturn: false
      } },
"get_pos_snapshot":
{ Args: { "p_branch": string }; Returns: Json
                           },
"get_support_ticket":
{ Args: { "p_ticket": string }; Returns: Json
                           },
"global_search":
{ Args: { "p_org": string,"p_query": string }; Returns: {
              "id": string,"kind": string,"subtitle": string,"title": string
            }[]
                           },
"help_feedback_summary":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"leave_organisation":
{ Args: { "p_org": string }; Returns: undefined
                           },
"list_staff":
{ Args: { "p_org": string }; Returns: {
              "email": string,"full_name": string,"is_owner": boolean,"job_title": string,"joined_at": string,"roles": Json,"status": Database["public"]['Enums']["membership_status"],"user_id": string
            }[]
                           },
"list_staff_logins":
{ Args: { "p_org": string }; Returns: {
              "last_login_at": string,"locked_until": string,"login_email": string,"pin_set_at": string,"user_id": string
            }[]
                           },
"list_support_tickets":
{ Args: { "p_org"?: string,"p_scope"?: string,"p_status"?: string }; Returns: Json
                           },
"map_prescription_item":
{ Args: { "p_item": string,"p_product": string }; Returns: undefined
                           },
"mark_help_feedback_reviewed":
{ Args: { "p_id": string }; Returns: undefined
                           },
"my_org_access":
{ Args: { "p_org": string }; Returns: Json
                           },
"my_permissions":
{ Args: { "p_org": string }; Returns: {
              "branch_id": string,"permission_code": string
            }[]
                           },
"open_cash_session":
{ Args: { "p_branch": string,"p_device"?: string,"p_opening_float": number }; Returns: string
                           },
"period_report":
{ Args: { "p_from": string,"p_org": string,"p_to": string }; Returns: Json
                           },
"platform_extend_trial":
{ Args: { "p_note"?: string,"p_org": string,"p_until": string }; Returns: Json
                           },
"platform_get_settings":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"platform_grant_access":
{ Args: { "p_amount"?: number,"p_note"?: string,"p_org": string,"p_period": string,"p_reference"?: string,"p_until"?: string }; Returns: Json
                           },
"platform_list_pharmacies":
{ Args: Record<PropertyKey, never>; Returns: {
              "access_status": string,"branches": number,"created_at": string,"currency_code": string,"id": string,"last_activity_at": string,"name": string,"owner_email": string,"owner_name": string,"paid_until": string,"products": number,"sales_30d": number,"sales_30d_total": number,"sales_7d": number,"sales_7d_total": number,"state": string,"suspended_reason": string,"trial_ends_at": string,"users": number
            }[]
                           },
"platform_org_activity":
{ Args: { "p_limit"?: number,"p_org": string }; Returns: {
              "action": string,"actor_name": string,"created_at": string,"entity_type": string,"summary": string
            }[]
                           },
"platform_reinstate":
{ Args: { "p_note"?: string,"p_org": string }; Returns: Json
                           },
"platform_send_test_sms":
{ Args: { "p_body"?: string,"p_phone": string }; Returns: Json
                           },
"platform_suspend":
{ Args: { "p_org": string,"p_reason": string }; Returns: Json
                           },
"platform_update_settings":
{ Args: { "p_offline_grace_hours": number,"p_payment_instructions": string,"p_trial_days": number }; Returns: Json
                           },
"post_goods_receipt":
{ Args: { "p_id": string }; Returns: undefined
                           },
"post_opening_stock":
{ Args: { "p_branch": string,"p_lines": Json }; Returns: number
                           },
"prepare_staff_account":
{ Args: { "p_branch": string,"p_full_name": string,"p_local": string,"p_org": string,"p_pin": string,"p_role_ids": (string)[] }; Returns: string
                           },
"provision_staff_account":
{ Args: { "p_branch": string,"p_full_name": string,"p_org": string,"p_pin": string,"p_role_ids": (string)[],"p_user": string }; Returns: undefined
                           },
"recall_batch_number":
{ Args: { "p_batch_number": string,"p_product": string,"p_reason": string }; Returns: number
                           },
"receive_stock_transfer":
{ Args: { "p_id": string,"p_items"?: Json }; Returns: undefined
                           },
"record_cash_movement":
{ Args: { "p_amount": number,"p_counter_account": string,"p_kind": string,"p_reason": string,"p_session": string }; Returns: string
                           },
"record_customer_payment":
{ Args: { "p_amount": number,"p_branch": string,"p_customer": string,"p_payment_method": string,"p_reference"?: string }; Returns: string
                           },
"record_expense":
{ Args: { "p_account": string,"p_amount": number,"p_attachment_path"?: string,"p_branch": string,"p_description": string,"p_expense_date": string,"p_payee"?: string,"p_payment_method": string,"p_reference"?: string }; Returns: string
                           },
"record_stocktake_counts":
{ Args: { "p_counts": Json,"p_id": string }; Returns: undefined
                           },
"record_supplier_payment":
{ Args: { "p_amount": number,"p_branch": string,"p_invoice"?: string,"p_notes"?: string,"p_payment_date": string,"p_payment_method": string,"p_reference"?: string,"p_supplier": string }; Returns: string
                           },
"refund_sale":
{ Args: { "p": Json }; Returns: Json
                           },
"register_device":
{ Args: { "p_branch": string,"p_name": string,"p_platform": Database["public"]['Enums']["device_platform"],"p_user_agent"?: string }; Returns: {
              "branch_id": string,
"code": string,
"created_at": string,
"id": string,
"last_seen_at": string | null,
"last_sync_at": string | null,
"name": string,
"offline_allocation_pct": number,
"org_id": string,
"platform": Database["public"]['Enums']["device_platform"],
"registered_by": string | null,
"revoked_at": string | null,
"status": Database["public"]['Enums']["device_status"],
"user_agent": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "devices"
        isOneToOne: true
        isSetofReturn: false
      } },
"remove_member":
{ Args: { "p_org": string,"p_reason"?: string,"p_user": string }; Returns: undefined
                           },
"reorder_suggestions":
{ Args: { "p_branch": string,"p_org": string }; Returns: {
              "base_unit": string,"name": string,"on_hand": number,"product_id": string,"reorder_level": number,"sku": string,"sold_30_days": number,"suggested_qty": number,"supplier_id": string,"supplier_name": string
            }[]
                           },
"reply_support_ticket":
{ Args: { "p_body": string,"p_ticket": string }; Returns: Json
                           },
"report_expiry":
{ Args: { "p_branch": string,"p_days": number,"p_org": string }; Returns: {
              "batch_id": string,"batch_number": string,"branch_name": string,"days_to_expiry": number,"expiry_date": string,"product_id": string,"product_name": string,"qty_on_hand": number,"status": Database["public"]['Enums']["batch_status"],"stock_value": number
            }[]
                           },
"report_inventory_valuation":
{ Args: { "p_branch": string,"p_org": string }; Returns: {
              "branch_id": string,"branch_name": string,"category": string,"product_id": string,"product_name": string,"qty_expired": number,"qty_restricted": number,"qty_sellable": number,"retail_value": number,"sku": string,"stock_value": number
            }[]
                           },
"report_low_stock":
{ Args: { "p_branch": string,"p_org": string }; Returns: {
              "avg_daily_sales": number,"branch_id": string,"branch_name": string,"days_of_cover": number,"product_id": string,"product_name": string,"qty_sellable": number,"reorder_level": number,"reorder_quantity": number,"sku": string
            }[]
                           },
"report_profit_and_loss":
{ Args: { "p_branch": string,"p_from": string,"p_org": string,"p_to": string }; Returns: {
              "account_code": string,"account_name": string,"amount": number,"section": string
            }[]
                           },
"report_sales":
{ Args: { "p_branch": string,"p_from": string,"p_group": string,"p_org": string,"p_to": string }; Returns: {
              "cost": number,"discounts": number,"gross_profit": number,"gross_sales": number,"group_key": string,"group_label": string,"items": number,"net_sales": number,"quantity": number,"refunds": number,"tax": number,"transactions": number
            }[]
                           },
"report_staff_activity":
{ Args: { "p_branch": string,"p_from": string,"p_org": string,"p_to": string }; Returns: {
              "adjustments_requested": number,"approvals": number,"cash_variance": number,"full_name": string,"items_sold": number,"refunds_count": number,"refunds_total": number,"sales_count": number,"sales_total": number,"user_id": string
            }[]
                           },
"report_trial_balance":
{ Args: { "p_as_of": string,"p_org": string }; Returns: {
              "account_code": string,"account_name": string,"account_type": Database["public"]['Enums']["account_type"],"balance": number,"credit": number,"debit": number
            }[]
                           },
"request_daily_report_now":
{ Args: { "p_date"?: string,"p_org": string }; Returns: string
                           },
"request_stock_adjustment":
{ Args: { "p_branch": string,"p_lines": Json,"p_notes": string }; Returns: string
                           },
"reset_staff_pin":
{ Args: { "p_org": string,"p_pin": string,"p_user": string }; Returns: undefined
                           },
"resolve_sync_conflict":
{ Args: { "p_dismiss": boolean,"p_id": string,"p_notes": string }; Returns: undefined
                           },
"revoke_device":
{ Args: { "p_device": string }; Returns: undefined
                           },
"revoke_staff_invitation":
{ Args: { "p_id": string }; Returns: undefined
                           },
"save_goods_receipt":
{ Args: { "p_branch": string,"p_id": string | null,"p_invoice_date": string | null,"p_invoice_number": string | null,"p_lines": Json,"p_notes": string | null,"p_po": string | null,"p_received_date": string,"p_supplier": string }; Returns: string
                           },
"save_help_article":
{ Args: { "p_body": string,"p_keywords": (string)[],"p_kind": string,"p_module": string,"p_outdated_note": string,"p_slug": string,"p_status": string,"p_steps": (string)[],"p_summary": string,"p_title": string }; Returns: string
                           },
"save_purchase_order":
{ Args: { "p_branch": string,"p_expected_date": string | null,"p_id": string | null,"p_lines": Json,"p_notes": string | null,"p_supplier": string }; Returns: string
                           },
"set_batch_status":
{ Args: { "p_batch": string,"p_reason": string,"p_status": Database["public"]['Enums']["batch_status"] }; Returns: undefined
                           },
"set_branch_hours":
{ Args: { "p_branch": string,"p_hours": Json }; Returns: undefined
                           },
"set_cash_session_float":
{ Args: { "p_opening_float": number,"p_session": string }; Returns: undefined
                           },
"set_daily_report_settings":
{ Args: { "p_delay_minutes": number,"p_enabled": boolean,"p_org": string,"p_recipients": (string)[] }; Returns: undefined
                           },
"set_daily_report_sms_phones":
{ Args: { "p_org": string,"p_phones": (string)[] }; Returns: (string)[]
                           },
"set_default_organisation":
{ Args: { "p_org": string }; Returns: undefined
                           },
"set_device_allocation":
{ Args: { "p_device": string,"p_name"?: string,"p_pct": number }; Returns: undefined
                           },
"set_help_article_status":
{ Args: { "p_outdated_note"?: string,"p_slug": string,"p_status": string }; Returns: undefined
                           },
"set_member_roles":
{ Args: { "p_assignments": Json,"p_org": string,"p_user": string }; Returns: undefined
                           },
"set_member_status":
{ Args: { "p_org": string,"p_status": Database["public"]['Enums']["membership_status"],"p_user": string }; Returns: undefined
                           },
"set_profile_photo":
{ Args: { "p_path": string,"p_user": string }; Returns: undefined
                           },
"set_support_ticket_status":
{ Args: { "p_status": string,"p_ticket": string }; Returns: undefined
                           },
"sms_claim_batch":
{ Args: { "p_limit"?: number }; Returns: {
              "attempts": number,"body": string,"id": string,"phone": string
            }[]
                           },
"sms_record_delivery":
{ Args: { "p_failure_reason"?: string,"p_provider_message_id": string,"p_status": string }; Returns: string
                           },
"sms_record_inbound":
{ Args: { "p_from": string,"p_provider_message_id"?: string,"p_source"?: string,"p_text": string }; Returns: string
                           },
"sms_record_send":
{ Args: { "p_cost"?: string,"p_error"?: string,"p_id": string,"p_ok": boolean,"p_provider_message_id"?: string,"p_provider_status"?: string,"p_retry"?: boolean }; Returns: string
                           },
"staff_login_available":
{ Args: { "p_local": string,"p_org": string }; Returns: boolean
                           },
"start_stocktake":
{ Args: { "p_branch": string,"p_category"?: string,"p_title": string }; Returns: string
                           },
"submit_help_feedback":
{ Args: { "p_app_version": string,"p_article": string,"p_comment": string,"p_helpful": boolean,"p_kind": string,"p_org": string,"p_platform": string }; Returns: undefined
                           },
"submit_purchase_order":
{ Args: { "p_id": string }; Returns: undefined
                           },
"submit_stocktake":
{ Args: { "p_id": string }; Returns: undefined
                           },
"submit_support_ticket":
{ Args: { "p_actual": string,"p_branch": string,"p_category": string,"p_client_id": string,"p_consent": boolean,"p_contact_preference": string,"p_description": string,"p_diagnostics": Json,"p_expected": string,"p_kind": string,"p_module": string,"p_org": string,"p_subject": string,"p_trying_to": string }; Returns: Json
                           },
"suggest_staff_login":
{ Args: { "p_full_name": string,"p_org": string }; Returns: string
                           },
"sync_push":
{ Args: { "p_device": string,"p_ops": Json }; Returns: Json
                           },
"transfer_ownership":
{ Args: { "p_keep_current_owner"?: boolean,"p_org": string,"p_user": string }; Returns: undefined
                           },
"verify_prescription":
{ Args: { "p_id": string,"p_notes"?: string }; Returns: undefined
                           },
"verify_report_scheduler_token":
{ Args: { "p_token": string }; Returns: boolean
                           },
"verify_sms_token":
{ Args: { "p_kind": string,"p_token": string }; Returns: boolean
                           },
"verify_staff_pin":
{ Args: { "p_email": string,"p_pin": string }; Returns: Json
                           },
"void_expense":
{ Args: { "p_expense": string,"p_reason": string }; Returns: undefined
                           }
          }
          Enums: {
            "account_type": "asset"|"liability"|"equity"|"revenue"|"expense","approval_status": "draft"|"pending_approval"|"approved"|"rejected"|"posted"|"cancelled","batch_status": "available"|"quarantined"|"recalled"|"damaged"|"disposed","device_platform": "web"|"pwa"|"android"|"windows","device_status": "active"|"revoked","membership_status": "active"|"suspended","movement_type": "opening_balance"|"receipt"|"sale"|"customer_return"|"adjustment_in"|"adjustment_out"|"transfer_out"|"transfer_in"|"stocktake_gain"|"stocktake_loss"|"disposal"|"purchase_return"|"sale_reversal","payment_kind": "cash"|"mobile_money"|"bank_transfer"|"card"|"credit"|"other","po_status": "draft"|"pending_approval"|"approved"|"partially_received"|"received"|"cancelled"|"closed","prescription_class": "none"|"pharmacy_only"|"prescription_only"|"controlled","prescription_status": "received"|"verified"|"partially_dispensed"|"dispensed"|"closed"|"cancelled","product_kind": "medicine"|"medical_device"|"cosmetic"|"supplement"|"consumable"|"other","record_status": "active"|"inactive","sale_status": "completed"|"partially_refunded"|"refunded","stocktake_status": "counting"|"submitted"|"approved"|"posted"|"cancelled","transfer_status": "draft"|"in_transit"|"received"|"cancelled"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "account_type": ["asset", "liability", "equity", "revenue", "expense"],"approval_status": ["draft", "pending_approval", "approved", "rejected", "posted", "cancelled"],"batch_status": ["available", "quarantined", "recalled", "damaged", "disposed"],"device_platform": ["web", "pwa", "android", "windows"],"device_status": ["active", "revoked"],"membership_status": ["active", "suspended"],"movement_type": ["opening_balance", "receipt", "sale", "customer_return", "adjustment_in", "adjustment_out", "transfer_out", "transfer_in", "stocktake_gain", "stocktake_loss", "disposal", "purchase_return", "sale_reversal"],"payment_kind": ["cash", "mobile_money", "bank_transfer", "card", "credit", "other"],"po_status": ["draft", "pending_approval", "approved", "partially_received", "received", "cancelled", "closed"],"prescription_class": ["none", "pharmacy_only", "prescription_only", "controlled"],"prescription_status": ["received", "verified", "partially_dispensed", "dispensed", "closed", "cancelled"],"product_kind": ["medicine", "medical_device", "cosmetic", "supplement", "consumable", "other"],"record_status": ["active", "inactive"],"sale_status": ["completed", "partially_refunded", "refunded"],"stocktake_status": ["counting", "submitted", "approved", "posted", "cancelled"],"transfer_status": ["draft", "in_transit", "received", "cancelled"]
          }
        }
} as const
