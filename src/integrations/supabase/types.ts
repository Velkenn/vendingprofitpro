export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      account_plans: {
        Row: {
          billing_customer_id: string | null
          billing_env: string | null
          billing_event_at: string | null
          billing_subscription_id: string | null
          created_at: string
          own_key: boolean
          plan: string
          pro_until: string | null
          tester: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          billing_customer_id?: string | null
          billing_env?: string | null
          billing_event_at?: string | null
          billing_subscription_id?: string | null
          created_at?: string
          own_key?: boolean
          plan?: string
          pro_until?: string | null
          tester?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          billing_customer_id?: string | null
          billing_env?: string | null
          billing_event_at?: string | null
          billing_subscription_id?: string | null
          created_at?: string
          own_key?: boolean
          plan?: string
          pro_until?: string | null
          tester?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_provider_settings: {
        Row: {
          created_at: string
          encrypted_api_key: string
          id: string
          is_default: boolean
          model: string
          provider: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          encrypted_api_key: string
          id?: string
          is_default?: boolean
          model: string
          provider: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          encrypted_api_key?: string
          id?: string
          is_default?: boolean
          model?: string
          provider?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_uses: {
        Row: {
          created_at: string
          id: string
          kind: string
          plan: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          plan: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          plan?: string
          user_id?: string
        }
        Relationships: []
      }
      api_usage_logs: {
        Row: {
          created_at: string
          estimated_cost_usd: number | null
          feature_type: string
          id: string
          input_tokens: number | null
          model_used: string
          output_tokens: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estimated_cost_usd?: number | null
          feature_type: string
          id?: string
          input_tokens?: number | null
          model_used: string
          output_tokens?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          estimated_cost_usd?: number | null
          feature_type?: string
          id?: string
          input_tokens?: number | null
          model_used?: string
          output_tokens?: number | null
          user_id?: string
        }
        Relationships: []
      }
      chip_chats: {
        Row: {
          answer: string
          created_at: string
          finished: boolean
          id: string
          model: string | null
          question: string
          rating: number | null
          user_id: string
        }
        Insert: {
          answer: string
          created_at?: string
          finished?: boolean
          id: string
          model?: string | null
          question: string
          rating?: number | null
          user_id: string
        }
        Update: {
          answer?: string
          created_at?: string
          finished?: boolean
          id?: string
          model?: string | null
          question?: string
          rating?: number | null
          user_id?: string
        }
        Relationships: []
      }
      chip_memories: {
        Row: {
          created_at: string
          id: string
          memory_text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          memory_text: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          memory_text?: string
          user_id?: string
        }
        Relationships: []
      }
      link_visits: {
        Row: {
          id: string
          slug: string
          visited_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          slug: string
          visited_at?: string
        }
        Update: {
          id?: string
          slug?: string
          visited_at?: string
        }
        Relationships: []
      }
      machine_sales: {
        Row: {
          cash_amount: number
          created_at: string
          credit_amount: number
          date: string
          id: string
          machine_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cash_amount?: number
          created_at?: string
          credit_amount?: number
          date: string
          id?: string
          machine_id: string
          user_id: string
        }
        Update: {
          cash_amount?: number
          created_at?: string
          credit_amount?: number
          date?: string
          id?: string
          machine_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "machine_sales_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
        ]
      }
      machine_skus: {
        Row: {
          created_at: string
          id: string
          machine_id: string
          sku_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          machine_id: string
          sku_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          machine_id?: string
          sku_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "machine_skus_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "machine_skus_sku_id_fkey"
            columns: ["sku_id"]
            isOneToOne: false
            referencedRelation: "skus"
            referencedColumns: ["id"]
          },
        ]
      }
      machines: {
        Row: {
          created_at: string
          id: string
          location: string | null
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          location?: string | null
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          location?: string | null
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      receipt_items: {
        Row: {
          created_at: string
          id: string
          is_personal: boolean
          line_kind: string
          line_total: number
          needs_review: boolean
          normalized_name: string | null
          pack_size: number | null
          pack_size_uom: string | null
          pack_source: string | null
          qty: number
          raw_name: string
          receipt_id: string
          sku_id: string | null
          unit_cost: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_personal?: boolean
          line_kind?: string
          line_total: number
          needs_review?: boolean
          normalized_name?: string | null
          pack_size?: number | null
          pack_size_uom?: string | null
          pack_source?: string | null
          qty?: number
          raw_name: string
          receipt_id: string
          sku_id?: string | null
          unit_cost?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_personal?: boolean
          line_kind?: string
          line_total?: number
          needs_review?: boolean
          normalized_name?: string | null
          pack_size?: number | null
          pack_size_uom?: string | null
          pack_source?: string | null
          qty?: number
          raw_name?: string
          receipt_id?: string
          sku_id?: string | null
          unit_cost?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "receipt_items_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipt_items_sku_id_fkey"
            columns: ["sku_id"]
            isOneToOne: false
            referencedRelation: "skus"
            referencedColumns: ["id"]
          },
        ]
      }
      receipt_reads: {
        Row: {
          created_at: string
          id: string
          plan: string
          receipt_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          plan: string
          receipt_id: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          plan?: string
          receipt_id?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      receipts: {
        Row: {
          check_reasons: string[]
          created_at: string
          discount_total: number | null
          file_hash: string | null
          id: string
          item_count: number | null
          items_gap: number | null
          parse_status: Database["public"]["Enums"]["parse_status_type"]
          pdf_url: string | null
          raw_result: Json | null
          read_method: string | null
          receipt_date: string
          receipt_identifier: string | null
          receipt_type: Database["public"]["Enums"]["receipt_type"] | null
          store_location: string | null
          subtotal: number | null
          tax: number | null
          total: number | null
          updated_at: string
          user_id: string
          vendor: Database["public"]["Enums"]["vendor_type"]
        }
        ComputedFields: never
        Insert: {
          check_reasons?: string[]
          created_at?: string
          discount_total?: number | null
          file_hash?: string | null
          id?: string
          item_count?: number | null
          items_gap?: number | null
          parse_status?: Database["public"]["Enums"]["parse_status_type"]
          pdf_url?: string | null
          raw_result?: Json | null
          read_method?: string | null
          receipt_date: string
          receipt_identifier?: string | null
          receipt_type?: Database["public"]["Enums"]["receipt_type"] | null
          store_location?: string | null
          subtotal?: number | null
          tax?: number | null
          total?: number | null
          updated_at?: string
          user_id: string
          vendor: Database["public"]["Enums"]["vendor_type"]
        }
        Update: {
          check_reasons?: string[]
          created_at?: string
          discount_total?: number | null
          file_hash?: string | null
          id?: string
          item_count?: number | null
          items_gap?: number | null
          parse_status?: Database["public"]["Enums"]["parse_status_type"]
          pdf_url?: string | null
          raw_result?: Json | null
          read_method?: string | null
          receipt_date?: string
          receipt_identifier?: string | null
          receipt_type?: Database["public"]["Enums"]["receipt_type"] | null
          store_location?: string | null
          subtotal?: number | null
          tax?: number | null
          total?: number | null
          updated_at?: string
          user_id?: string
          vendor?: Database["public"]["Enums"]["vendor_type"]
        }
        Relationships: []
      }
      restock_warnings_shown: {
        Row: {
          alert_key: string | null
          created_at: string
          feature_type: string
          id: string
          shown_date: string
          sku_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alert_key?: string | null
          created_at?: string
          feature_type?: string
          id?: string
          shown_date?: string
          sku_id?: string | null
          user_id: string
        }
        Update: {
          alert_key?: string | null
          created_at?: string
          feature_type?: string
          id?: string
          shown_date?: string
          sku_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      sku_aliases: {
        Row: {
          created_at: string
          id: string
          pack_size_override: number | null
          raw_name_pattern: string
          sku_id: string
          vendor: Database["public"]["Enums"]["vendor_type"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          pack_size_override?: number | null
          raw_name_pattern: string
          sku_id: string
          vendor: Database["public"]["Enums"]["vendor_type"]
        }
        Update: {
          created_at?: string
          id?: string
          pack_size_override?: number | null
          raw_name_pattern?: string
          sku_id?: string
          vendor?: Database["public"]["Enums"]["vendor_type"]
        }
        Relationships: [
          {
            foreignKeyName: "sku_aliases_sku_id_fkey"
            columns: ["sku_id"]
            isOneToOne: false
            referencedRelation: "skus"
            referencedColumns: ["id"]
          },
        ]
      }
      skus: {
        Row: {
          category: string | null
          created_at: string
          default_is_personal: boolean
          id: string
          rebuy_status: Database["public"]["Enums"]["rebuy_status_type"]
          sell_price: number | null
          sku_name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          default_is_personal?: boolean
          id?: string
          rebuy_status?: Database["public"]["Enums"]["rebuy_status_type"]
          sell_price?: number | null
          sku_name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string | null
          created_at?: string
          default_is_personal?: boolean
          id?: string
          rebuy_status?: Database["public"]["Enums"]["rebuy_status_type"]
          sell_price?: number | null
          sku_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          created_at: string
          id: string
          updated_at: string
          user_id: string
          week_start_day: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
          week_start_day?: number
        }
        Update: {
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
          week_start_day?: number
        }
        Relationships: []
      }
    }
    Views: {
      receipt_item_costs: {
        Row: {
          cost_per_unit: number | null
          cost_total: number | null
          created_at: string | null
          id: string | null
          is_personal: boolean | null
          line_kind: string | null
          line_total: number | null
          needs_review: boolean | null
          normalized_name: string | null
          pack_size: number | null
          pack_size_uom: string | null
          pack_source: string | null
          qty: number | null
          raw_name: string | null
          receipt_date: string | null
          receipt_id: string | null
          savings_share: number | null
          sell_price: number | null
          sku_id: string | null
          sku_name: string | null
          store_location: string | null
          tax_share: number | null
          units: number | null
          unverified: boolean | null
          user_id: string | null
          vendor: Database["public"]["Enums"]["vendor_type"] | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "receipt_items_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipt_items_sku_id_fkey"
            columns: ["sku_id"]
            isOneToOne: false
            referencedRelation: "skus"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      rate_chip_chat: {
        Args: { p_chat: string; p_rating: number | null }
        Returns: boolean
      }
      decrypt_ai_key: {
        Args: { enc_key: string; encrypted_text: string }
        Returns: string
      }
      encrypt_ai_key: {
        Args: { enc_key: string; plain_text: string }
        Returns: string
      }
      evaluate_test_skus: {
        Args: { p_user_id: string }
        Returns: {
          new_status: string
          old_status: string
          sku_id: string
          sku_name: string
        }[]
      }
      finish_receipt_read: {
        Args: { p_ok: boolean; p_read: string }
        Returns: undefined
      }
      is_admin_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      my_receipt_plan: { Args: Record<PropertyKey, never>; Returns: Json }
      plan_for: { Args: { p_user: string }; Returns: string }
      receipt_cost_summary: {
        Args: { p_end?: string; p_start?: string }
        Returns: Json
      }
      receipt_estimates: {
        Args: Record<PropertyKey, never>
        Returns: {
          business_lines: number
          est_profit: number
          priced_lines: number
          receipt_id: string
        }[]
      }
      receipt_limits: { Args: Record<PropertyKey, never>; Returns: Json }
      receipt_product_cost: {
        Args: {
          p_base: number
          p_discount: number
          p_line: number
          p_tax: number
        }
        Returns: number
      }
      receipts_used: {
        Args: { p_since: string; p_user: string }
        Returns: number
      }
      record_link_visit: { Args: { p_slug: string }; Returns: undefined }
      set_pro_from_billing: {
        Args: {
          p_active: boolean
          p_customer: string
          p_env: string
          p_event_at: string
          p_subscription: string
          p_until: string
          p_user: string
        }
        Returns: string
      }
      start_ai_use: { Args: { p_kind: string; p_user: string }; Returns: Json }
      start_receipt_read: {
        Args: { p_receipt: string; p_user: string }
        Returns: Json
      }
    }
    Enums: {
      parse_status_type: "PENDING" | "PARSED" | "PARTIAL_PARSE" | "FAILED"
      rebuy_status_type: "Rebuy" | "Test" | "Do Not Rebuy" | "Core" | "Failed"
      receipt_type:
        | "sams_scan_and_go"
        | "walmart_store"
        | "walmart_delivery"
        | "csv_import"
      vendor_type: "sams" | "walmart" | "other"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      parse_status_type: ["PENDING", "PARSED", "PARTIAL_PARSE", "FAILED"],
      rebuy_status_type: ["Rebuy", "Test", "Do Not Rebuy", "Core", "Failed"],
      receipt_type: [
        "sams_scan_and_go",
        "walmart_store",
        "walmart_delivery",
        "csv_import",
      ],
      vendor_type: ["sams", "walmart", "other"],
    },
  },
} as const
