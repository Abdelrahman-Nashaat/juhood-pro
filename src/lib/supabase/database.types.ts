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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      accredited_scope: {
        Row: {
          id: string
          note: string | null
          standard: string | null
          test_key: string
          updated_at: string
          updated_by: string | null
          valid_from: string | null
          valid_to: string | null
        }
        Insert: {
          id?: string
          note?: string | null
          standard?: string | null
          test_key: string
          updated_at?: string
          updated_by?: string | null
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          id?: string
          note?: string | null
          standard?: string | null
          test_key?: string
          updated_at?: string
          updated_by?: string | null
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accredited_scope_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      app_errors: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          context: Json
          deployment: string | null
          digest: string | null
          employee_id: string | null
          event: string
          fingerprint: string
          id: string
          level: string
          message: string
          method: string | null
          occurred_at: string
          ref: string
          route: string | null
          source: string
          stack: string | null
        }
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          context?: Json
          deployment?: string | null
          digest?: string | null
          employee_id?: string | null
          event: string
          fingerprint: string
          id?: string
          level?: string
          message: string
          method?: string | null
          occurred_at?: string
          ref: string
          route?: string | null
          source: string
          stack?: string | null
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          context?: Json
          deployment?: string | null
          digest?: string | null
          employee_id?: string | null
          event?: string
          fingerprint?: string
          id?: string
          level?: string
          message?: string
          method?: string | null
          occurred_at?: string
          ref?: string
          route?: string | null
          source?: string
          stack?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_errors_acknowledged_by_fkey"
            columns: ["acknowledged_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_errors_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      attachments: {
        Row: {
          created_at: string
          deleted_at: string | null
          doc_type: string
          entity_id: string
          entity_type: string
          id: string
          mime_type: string | null
          name: string
          size_bytes: number | null
          storage_path: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          doc_type?: string
          entity_id: string
          entity_type: string
          id?: string
          mime_type?: string | null
          name: string
          size_bytes?: number | null
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          doc_type?: string
          entity_id?: string
          entity_type?: string
          id?: string
          mime_type?: string | null
          name?: string
          size_bytes?: number | null
          storage_path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: number
          ip: string | null
          summary: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: never
          ip?: string | null
          summary?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: never
          ip?: string | null
          summary?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      borehole_strata: {
        Row: {
          borehole_id: string
          color: string | null
          consistency: string | null
          created_at: string
          created_by: string
          deleted_at: string | null
          depth_from: number
          depth_to: number
          description_ar: string
          description_en: string | null
          id: string
          moisture: string | null
          notes: string | null
          updated_at: string
          uscs: string | null
        }
        Insert: {
          borehole_id: string
          color?: string | null
          consistency?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          depth_from: number
          depth_to: number
          description_ar?: string
          description_en?: string | null
          id?: string
          moisture?: string | null
          notes?: string | null
          updated_at?: string
          uscs?: string | null
        }
        Update: {
          borehole_id?: string
          color?: string | null
          consistency?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          depth_from?: number
          depth_to?: number
          description_ar?: string
          description_en?: string | null
          id?: string
          moisture?: string | null
          notes?: string | null
          updated_at?: string
          uscs?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "borehole_strata_borehole_id_fkey"
            columns: ["borehole_id"]
            isOneToOne: false
            referencedRelation: "boreholes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "borehole_strata_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      boreholes: {
        Row: {
          code: string
          created_at: string
          created_by: string
          deleted_at: string | null
          drilled_date: string | null
          drilling_method: string | null
          easting: number | null
          ground_elevation: number | null
          id: string
          latitude: number | null
          location: string | null
          longitude: number | null
          northing: number | null
          notes: string | null
          project_id: string
          total_depth: number | null
          updated_at: string
          water_table_depth: number | null
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          drilled_date?: string | null
          drilling_method?: string | null
          easting?: number | null
          ground_elevation?: number | null
          id?: string
          latitude?: number | null
          location?: string | null
          longitude?: number | null
          northing?: number | null
          notes?: string | null
          project_id: string
          total_depth?: number | null
          updated_at?: string
          water_table_depth?: number | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          drilled_date?: string | null
          drilling_method?: string | null
          easting?: number | null
          ground_elevation?: number | null
          id?: string
          latitude?: number | null
          location?: string | null
          longitude?: number | null
          northing?: number | null
          notes?: string | null
          project_id?: string
          total_depth?: number | null
          updated_at?: string
          water_table_depth?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "boreholes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boreholes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      calibrations: {
        Row: {
          attachment_url: string | null
          calibrated_at: string
          calibrated_by: string | null
          certificate_no: string | null
          created_at: string
          created_by: string
          due_at: string | null
          equipment_id: string
          id: string
          notes: string | null
          result: string
          updated_at: string
        }
        Insert: {
          attachment_url?: string | null
          calibrated_at: string
          calibrated_by?: string | null
          certificate_no?: string | null
          created_at?: string
          created_by?: string
          due_at?: string | null
          equipment_id: string
          id?: string
          notes?: string | null
          result?: string
          updated_at?: string
        }
        Update: {
          attachment_url?: string | null
          calibrated_at?: string
          calibrated_by?: string | null
          certificate_no?: string | null
          created_at?: string
          created_by?: string
          due_at?: string | null
          equipment_id?: string
          id?: string
          notes?: string | null
          result?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calibrations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calibrations_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      certificate_scans: {
        Row: {
          cert_number: string | null
          certificate_id: string | null
          created_at: string
          id: number
          ip: string | null
          result: string
          user_agent: string | null
        }
        Insert: {
          cert_number?: string | null
          certificate_id?: string | null
          created_at?: string
          id?: never
          ip?: string | null
          result: string
          user_agent?: string | null
        }
        Update: {
          cert_number?: string | null
          certificate_id?: string | null
          created_at?: string
          id?: never
          ip?: string | null
          result?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "certificate_scans_certificate_id_fkey"
            columns: ["certificate_id"]
            isOneToOne: false
            referencedRelation: "certificates"
            referencedColumns: ["id"]
          },
        ]
      }
      certificates: {
        Row: {
          cert_number: string | null
          client_id: string | null
          content_hash: string
          created_at: string
          deleted_at: string | null
          id: string
          issued_at: string
          issued_by: string
          project_id: string | null
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          snapshot: Json
          status: Database["public"]["Enums"]["certificate_status"]
          subject_id: string | null
          subject_serial: string | null
          subject_type: string
          superseded_by: string | null
          title: string
          updated_at: string
          verify_token: string
        }
        Insert: {
          cert_number?: string | null
          client_id?: string | null
          content_hash: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          issued_at?: string
          issued_by?: string
          project_id?: string | null
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          snapshot?: Json
          status?: Database["public"]["Enums"]["certificate_status"]
          subject_id?: string | null
          subject_serial?: string | null
          subject_type: string
          superseded_by?: string | null
          title: string
          updated_at?: string
          verify_token: string
        }
        Update: {
          cert_number?: string | null
          client_id?: string | null
          content_hash?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          issued_at?: string
          issued_by?: string
          project_id?: string | null
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          snapshot?: Json
          status?: Database["public"]["Enums"]["certificate_status"]
          subject_id?: string | null
          subject_serial?: string | null
          subject_type?: string
          superseded_by?: string | null
          title?: string
          updated_at?: string
          verify_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_issued_by_fkey"
            columns: ["issued_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "certificates"
            referencedColumns: ["id"]
          },
        ]
      }
      client_agreements: {
        Row: {
          agreed_amount: number
          client_id: string
          created_at: string
          created_by: string | null
          currency: string
          deleted_at: string | null
          id: string
          installments_count: number | null
          notes: string | null
          updated_at: string
        }
        Insert: {
          agreed_amount: number
          client_id: string
          created_at?: string
          created_by?: string | null
          currency?: string
          deleted_at?: string | null
          id?: string
          installments_count?: number | null
          notes?: string | null
          updated_at?: string
        }
        Update: {
          agreed_amount?: number
          client_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          deleted_at?: string | null
          id?: string
          installments_count?: number | null
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_agreements_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_agreements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          additional_no: string | null
          building_no: string | null
          city: string | null
          client_type: Database["public"]["Enums"]["client_type"]
          code: string | null
          contact_person: string | null
          contact_phone: string | null
          cr_number: string | null
          created_at: string
          created_by: string
          deleted_at: string | null
          district: string | null
          email: string | null
          id: string
          is_active: boolean
          name_ar: string
          name_en: string | null
          national_address: string | null
          notes: string | null
          phone: string | null
          postal_code: string | null
          street: string | null
          updated_at: string
          vat_number: string | null
        }
        Insert: {
          additional_no?: string | null
          building_no?: string | null
          city?: string | null
          client_type?: Database["public"]["Enums"]["client_type"]
          code?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          cr_number?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          district?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name_ar: string
          name_en?: string | null
          national_address?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          street?: string | null
          updated_at?: string
          vat_number?: string | null
        }
        Update: {
          additional_no?: string | null
          building_no?: string | null
          city?: string | null
          client_type?: Database["public"]["Enums"]["client_type"]
          code?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          cr_number?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          district?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name_ar?: string
          name_en?: string | null
          national_address?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          street?: string | null
          updated_at?: string
          vat_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      company_settings: {
        Row: {
          accreditation_body: string | null
          accreditation_cert_no: string | null
          accreditation_location: string | null
          accreditation_name: string | null
          accreditation_no: string | null
          accreditation_scope_url: string | null
          accreditation_standard: string | null
          accreditation_symbol_url: string | null
          accreditation_valid_from: string | null
          accreditation_valid_to: string | null
          additional_no: string | null
          address: string | null
          aramco_vendor_no: string | null
          building_no: string | null
          city: string | null
          country: string | null
          cr_number: string | null
          district: string | null
          email: string | null
          id: boolean
          lab_license_authority: string | null
          lab_license_no: string | null
          logo_url: string | null
          name_ar: string
          name_en: string | null
          phone: string | null
          postal_code: string | null
          report_footer_ar: string | null
          slogan_ar: string | null
          stamp_url: string | null
          street: string | null
          updated_at: string
          updated_by: string | null
          vat_number: string | null
          website: string | null
          zatca_industry: string | null
        }
        Insert: {
          accreditation_body?: string | null
          accreditation_cert_no?: string | null
          accreditation_location?: string | null
          accreditation_name?: string | null
          accreditation_no?: string | null
          accreditation_scope_url?: string | null
          accreditation_standard?: string | null
          accreditation_symbol_url?: string | null
          accreditation_valid_from?: string | null
          accreditation_valid_to?: string | null
          additional_no?: string | null
          address?: string | null
          aramco_vendor_no?: string | null
          building_no?: string | null
          city?: string | null
          country?: string | null
          cr_number?: string | null
          district?: string | null
          email?: string | null
          id?: boolean
          lab_license_authority?: string | null
          lab_license_no?: string | null
          logo_url?: string | null
          name_ar?: string
          name_en?: string | null
          phone?: string | null
          postal_code?: string | null
          report_footer_ar?: string | null
          slogan_ar?: string | null
          stamp_url?: string | null
          street?: string | null
          updated_at?: string
          updated_by?: string | null
          vat_number?: string | null
          website?: string | null
          zatca_industry?: string | null
        }
        Update: {
          accreditation_body?: string | null
          accreditation_cert_no?: string | null
          accreditation_location?: string | null
          accreditation_name?: string | null
          accreditation_no?: string | null
          accreditation_scope_url?: string | null
          accreditation_standard?: string | null
          accreditation_symbol_url?: string | null
          accreditation_valid_from?: string | null
          accreditation_valid_to?: string | null
          additional_no?: string | null
          address?: string | null
          aramco_vendor_no?: string | null
          building_no?: string | null
          city?: string | null
          country?: string | null
          cr_number?: string | null
          district?: string | null
          email?: string | null
          id?: boolean
          lab_license_authority?: string | null
          lab_license_no?: string | null
          logo_url?: string | null
          name_ar?: string
          name_en?: string | null
          phone?: string | null
          postal_code?: string | null
          report_footer_ar?: string | null
          slogan_ar?: string | null
          stamp_url?: string | null
          street?: string | null
          updated_at?: string
          updated_by?: string | null
          vat_number?: string | null
          website?: string | null
          zatca_industry?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      counters: {
        Row: {
          scope: string
          value: number
        }
        Insert: {
          scope: string
          value?: number
        }
        Update: {
          scope?: string
          value?: number
        }
        Relationships: []
      }
      employee_permissions: {
        Row: {
          created_at: string
          employee_id: string
          granted: boolean
          granted_by: string | null
          permission_key: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          granted: boolean
          granted_by?: string | null
          permission_key: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          granted?: boolean
          granted_by?: string | null
          permission_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_permissions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_permissions_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_permissions_permission_key_fkey"
            columns: ["permission_key"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["key"]
          },
        ]
      }
      employees: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          email: string
          full_name: string
          id: string
          is_active: boolean
          job_title: string | null
          phone: string | null
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          email: string
          full_name: string
          id: string
          is_active?: boolean
          job_title?: string | null
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          job_title?: string | null
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employees_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment: {
        Row: {
          category: string
          code: string | null
          created_at: string
          created_by: string
          deleted_at: string | null
          id: string
          location: string | null
          manufacturer: string | null
          model: string | null
          name_ar: string
          name_en: string | null
          notes: string | null
          requires_calibration: boolean
          serial_no: string | null
          status: string
          updated_at: string
        }
        Insert: {
          category: string
          code?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          id?: string
          location?: string | null
          manufacturer?: string | null
          model?: string | null
          name_ar: string
          name_en?: string | null
          notes?: string | null
          requires_calibration?: boolean
          serial_no?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          category?: string
          code?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          id?: string
          location?: string | null
          manufacturer?: string | null
          model?: string | null
          name_ar?: string
          name_en?: string | null
          notes?: string | null
          requires_calibration?: boolean
          serial_no?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      installment_plans: {
        Row: {
          count: number
          created_at: string
          created_by: string
          frequency: string
          id: string
          invoice_id: string
          notes: string | null
          start_date: string
          updated_at: string
        }
        Insert: {
          count: number
          created_at?: string
          created_by?: string
          frequency?: string
          id?: string
          invoice_id: string
          notes?: string | null
          start_date?: string
          updated_at?: string
        }
        Update: {
          count?: number
          created_at?: string
          created_by?: string
          frequency?: string
          id?: string
          invoice_id?: string
          notes?: string | null
          start_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "installment_plans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_plans_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      installments: {
        Row: {
          amount: number
          created_at: string
          due_date: string
          id: string
          invoice_id: string
          paid_amount: number
          plan_id: string
          seq: number
          status: Database["public"]["Enums"]["installment_status"]
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          due_date: string
          id?: string
          invoice_id: string
          paid_amount?: number
          plan_id: string
          seq: number
          status?: Database["public"]["Enums"]["installment_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          due_date?: string
          id?: string
          invoice_id?: string
          paid_amount?: number
          plan_id?: string
          seq?: number
          status?: Database["public"]["Enums"]["installment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "installments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "installment_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_items: {
        Row: {
          created_at: string
          description: string
          discount: number
          id: string
          invoice_id: string
          line_subtotal: number
          line_total: number
          line_vat: number
          quantity: number
          sort_order: number
          test_key: string | null
          unit_price: number
          vat_category: string
          vat_rate: number
        }
        Insert: {
          created_at?: string
          description: string
          discount?: number
          id?: string
          invoice_id: string
          line_subtotal?: number
          line_total?: number
          line_vat?: number
          quantity?: number
          sort_order?: number
          test_key?: string | null
          unit_price?: number
          vat_category?: string
          vat_rate?: number
        }
        Update: {
          created_at?: string
          description?: string
          discount?: number
          id?: string
          invoice_id?: string
          line_subtotal?: number
          line_total?: number
          line_vat?: number
          quantity?: number
          sort_order?: number
          test_key?: string | null
          unit_price?: number
          vat_category?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          client_id: string
          created_at: string
          created_by: string
          currency: string
          deleted_at: string | null
          discount: number
          due_date: string | null
          id: string
          invoice_number: string | null
          invoice_type: string
          issue_date: string
          note_reason: string | null
          note_type: string | null
          notes: string | null
          original_invoice_id: string | null
          paid_amount: number
          project_id: string | null
          service_request_id: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          subtotal: number
          supply_date: string | null
          total: number
          updated_at: string
          vat_amount: number
          vat_rate: number
          zatca_cleared_at: string | null
          zatca_egs_id: string | null
          zatca_env: string | null
          zatca_hash: string | null
          zatca_icv: number | null
          zatca_pih: string | null
          zatca_qr: string | null
          zatca_signed_at: string | null
          zatca_stamp: string | null
          zatca_status: string
          zatca_uuid: string | null
          zatca_xml: string | null
        }
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string
          currency?: string
          deleted_at?: string | null
          discount?: number
          due_date?: string | null
          id?: string
          invoice_number?: string | null
          invoice_type?: string
          issue_date?: string
          note_reason?: string | null
          note_type?: string | null
          notes?: string | null
          original_invoice_id?: string | null
          paid_amount?: number
          project_id?: string | null
          service_request_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal?: number
          supply_date?: string | null
          total?: number
          updated_at?: string
          vat_amount?: number
          vat_rate?: number
          zatca_cleared_at?: string | null
          zatca_egs_id?: string | null
          zatca_env?: string | null
          zatca_hash?: string | null
          zatca_icv?: number | null
          zatca_pih?: string | null
          zatca_qr?: string | null
          zatca_signed_at?: string | null
          zatca_stamp?: string | null
          zatca_status?: string
          zatca_uuid?: string | null
          zatca_xml?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string
          currency?: string
          deleted_at?: string | null
          discount?: number
          due_date?: string | null
          id?: string
          invoice_number?: string | null
          invoice_type?: string
          issue_date?: string
          note_reason?: string | null
          note_type?: string | null
          notes?: string | null
          original_invoice_id?: string | null
          paid_amount?: number
          project_id?: string | null
          service_request_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal?: number
          supply_date?: string | null
          total?: number
          updated_at?: string
          vat_amount?: number
          vat_rate?: number
          zatca_cleared_at?: string | null
          zatca_egs_id?: string | null
          zatca_env?: string | null
          zatca_hash?: string | null
          zatca_icv?: number | null
          zatca_pih?: string | null
          zatca_qr?: string | null
          zatca_signed_at?: string | null
          zatca_stamp?: string | null
          zatca_status?: string
          zatca_uuid?: string | null
          zatca_xml?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_original_invoice_id_fkey"
            columns: ["original_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_service_request_id_fkey"
            columns: ["service_request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_zatca_egs_id_fkey"
            columns: ["zatca_egs_id"]
            isOneToOne: false
            referencedRelation: "zatca_egs_units"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          href: string | null
          id: number
          kind: string
          read_at: string | null
          recipient_id: string
          title: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          href?: string | null
          id?: never
          kind: string
          read_at?: string | null
          recipient_id: string
          title: string
        }
        Update: {
          body?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          href?: string | null
          id?: never
          kind?: string
          read_at?: string | null
          recipient_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          client_id: string
          created_at: string
          deleted_at: string | null
          id: string
          installment_id: string | null
          invoice_id: string | null
          method: Database["public"]["Enums"]["payment_method"]
          notes: string | null
          paid_at: string
          receipt_number: string | null
          recorded_by: string
          reference: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          client_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          installment_id?: string | null
          invoice_id?: string | null
          method?: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          paid_at?: string
          receipt_number?: string | null
          recorded_by?: string
          reference?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          installment_id?: string | null
          invoice_id?: string | null
          method?: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          paid_at?: string
          receipt_number?: string | null
          recorded_by?: string
          reference?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          category: string
          description: string
          key: string
        }
        Insert: {
          category: string
          description: string
          key: string
        }
        Update: {
          category?: string
          description?: string
          key?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          city: string | null
          client_id: string
          code: string | null
          consultant: string | null
          contractor: string | null
          created_at: string
          created_by: string
          deleted_at: string | null
          description: string | null
          end_date: string | null
          id: string
          location: string | null
          name_ar: string
          name_en: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["project_status"]
          updated_at: string
        }
        Insert: {
          city?: string | null
          client_id: string
          code?: string | null
          consultant?: string | null
          contractor?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          description?: string | null
          end_date?: string | null
          id?: string
          location?: string | null
          name_ar: string
          name_en?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          updated_at?: string
        }
        Update: {
          city?: string | null
          client_id?: string
          code?: string | null
          consultant?: string | null
          contractor?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          description?: string | null
          end_date?: string | null
          id?: string
          location?: string | null
          name_ar?: string
          name_en?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      report_attachments: {
        Row: {
          created_at: string
          id: string
          mime: string | null
          name: string
          report_id: string
          size_bytes: number | null
          storage_path: string
          uploaded_by: string
        }
        Insert: {
          created_at?: string
          id?: string
          mime?: string | null
          name: string
          report_id: string
          size_bytes?: number | null
          storage_path: string
          uploaded_by?: string
        }
        Update: {
          created_at?: string
          id?: string
          mime?: string | null
          name?: string
          report_id?: string
          size_bytes?: number | null
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_attachments_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      report_tests: {
        Row: {
          created_at: string
          report_id: string
          sort_order: number
          test_id: string
        }
        Insert: {
          created_at?: string
          report_id: string
          sort_order?: number
          test_id: string
        }
        Update: {
          created_at?: string
          report_id?: string
          sort_order?: number
          test_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_tests_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_tests_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          approval_snapshot: Json | null
          approved_at: string | null
          approved_by: string | null
          client_id: string | null
          content: Json
          created_at: string
          created_by: string
          deleted_at: string | null
          id: string
          is_template: boolean
          language: string
          passed: boolean | null
          performed_at: string | null
          performed_by: string | null
          project_id: string | null
          remarks: string | null
          report_type: string
          request_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          serial: string | null
          status: string
          supersedes_report_id: string | null
          template_name: string | null
          title: string
          updated_at: string
          version: number
        }
        Insert: {
          approval_snapshot?: Json | null
          approved_at?: string | null
          approved_by?: string | null
          client_id?: string | null
          content?: Json
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          id?: string
          is_template?: boolean
          language?: string
          passed?: boolean | null
          performed_at?: string | null
          performed_by?: string | null
          project_id?: string | null
          remarks?: string | null
          report_type?: string
          request_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          serial?: string | null
          status?: string
          supersedes_report_id?: string | null
          template_name?: string | null
          title?: string
          updated_at?: string
          version?: number
        }
        Update: {
          approval_snapshot?: Json | null
          approved_at?: string | null
          approved_by?: string | null
          client_id?: string | null
          content?: Json
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          id?: string
          is_template?: boolean
          language?: string
          passed?: boolean | null
          performed_at?: string | null
          performed_by?: string | null
          project_id?: string | null
          remarks?: string | null
          report_type?: string
          request_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          serial?: string | null
          status?: string
          supersedes_report_id?: string | null
          template_name?: string | null
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "reports_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_supersedes_report_id_fkey"
            columns: ["supersedes_report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission_key: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Insert: {
          permission_key: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          permission_key?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_key_fkey"
            columns: ["permission_key"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["key"]
          },
        ]
      }
      samples: {
        Row: {
          borehole_id: string | null
          code: string | null
          condition: string | null
          created_at: string
          created_by: string
          deleted_at: string | null
          depth_from: number | null
          depth_to: number | null
          description: string | null
          id: string
          notes: string | null
          project_id: string | null
          received_by: string | null
          received_date: string
          request_id: string | null
          sample_type: Database["public"]["Enums"]["sample_type"]
          source_location: string | null
          station: string | null
          status: Database["public"]["Enums"]["sample_status"]
          updated_at: string
        }
        Insert: {
          borehole_id?: string | null
          code?: string | null
          condition?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          depth_from?: number | null
          depth_to?: number | null
          description?: string | null
          id?: string
          notes?: string | null
          project_id?: string | null
          received_by?: string | null
          received_date?: string
          request_id?: string | null
          sample_type?: Database["public"]["Enums"]["sample_type"]
          source_location?: string | null
          station?: string | null
          status?: Database["public"]["Enums"]["sample_status"]
          updated_at?: string
        }
        Update: {
          borehole_id?: string | null
          code?: string | null
          condition?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          depth_from?: number | null
          depth_to?: number | null
          description?: string | null
          id?: string
          notes?: string | null
          project_id?: string | null
          received_by?: string | null
          received_date?: string
          request_id?: string | null
          sample_type?: Database["public"]["Enums"]["sample_type"]
          source_location?: string | null
          station?: string | null
          status?: Database["public"]["Enums"]["sample_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "samples_borehole_id_fkey"
            columns: ["borehole_id"]
            isOneToOne: false
            referencedRelation: "boreholes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "samples_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "samples_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "samples_received_by_fkey"
            columns: ["received_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "samples_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      service_requests: {
        Row: {
          assigned_to: string | null
          client_id: string
          created_at: string
          created_by: string
          deleted_at: string | null
          description: string | null
          due_date: string | null
          id: string
          priority: Database["public"]["Enums"]["request_priority"]
          project_id: string | null
          received_date: string
          request_type: string | null
          serial: string | null
          status: Database["public"]["Enums"]["request_status"]
          title: string | null
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          client_id: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["request_priority"]
          project_id?: string | null
          received_date?: string
          request_type?: string | null
          serial?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          title?: string | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          client_id?: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["request_priority"]
          project_id?: string | null
          received_date?: string
          request_type?: string | null
          serial?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_requests_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      test_equipment: {
        Row: {
          calibration_id: string | null
          created_at: string
          equipment_id: string
          test_id: string
        }
        Insert: {
          calibration_id?: string | null
          created_at?: string
          equipment_id: string
          test_id: string
        }
        Update: {
          calibration_id?: string | null
          created_at?: string
          equipment_id?: string
          test_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_equipment_calibration_id_fkey"
            columns: ["calibration_id"]
            isOneToOne: false
            referencedRelation: "calibrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_equipment_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_equipment_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      test_links: {
        Row: {
          created_at: string
          id: string
          relation: string
          source_test_id: string
          test_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          relation: string
          source_test_id: string
          test_id: string
        }
        Update: {
          created_at?: string
          id?: string
          relation?: string
          source_test_id?: string
          test_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_links_source_test_id_fkey"
            columns: ["source_test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_links_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      tests: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          assigned_to: string | null
          borehole_id: string | null
          computed: Json
          created_at: string
          created_by: string
          deleted_at: string | null
          id: string
          method_version: string | null
          passed: boolean | null
          performed_by: string | null
          performed_date: string | null
          raw_inputs: Json
          remarks: string | null
          request_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sample_id: string | null
          standard: string | null
          status: Database["public"]["Enums"]["test_status"]
          test_key: string
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          assigned_to?: string | null
          borehole_id?: string | null
          computed?: Json
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          id?: string
          method_version?: string | null
          passed?: boolean | null
          performed_by?: string | null
          performed_date?: string | null
          raw_inputs?: Json
          remarks?: string | null
          request_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sample_id?: string | null
          standard?: string | null
          status?: Database["public"]["Enums"]["test_status"]
          test_key: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          assigned_to?: string | null
          borehole_id?: string | null
          computed?: Json
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          id?: string
          method_version?: string | null
          passed?: boolean | null
          performed_by?: string | null
          performed_date?: string | null
          raw_inputs?: Json
          remarks?: string | null
          request_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sample_id?: string | null
          standard?: string | null
          status?: Database["public"]["Enums"]["test_status"]
          test_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tests_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tests_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tests_borehole_id_fkey"
            columns: ["borehole_id"]
            isOneToOne: false
            referencedRelation: "boreholes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tests_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tests_sample_id_fkey"
            columns: ["sample_id"]
            isOneToOne: false
            referencedRelation: "samples"
            referencedColumns: ["id"]
          },
        ]
      }
      uptime_checks: {
        Row: {
          checked_at: string
          id: number
          note: string | null
          ok: boolean | null
          request_id: number | null
          status_code: number | null
        }
        Insert: {
          checked_at?: string
          id?: never
          note?: string | null
          ok?: boolean | null
          request_id?: number | null
          status_code?: number | null
        }
        Update: {
          checked_at?: string
          id?: never
          note?: string | null
          ok?: boolean | null
          request_id?: number | null
          status_code?: number | null
        }
        Relationships: []
      }
      zatca_egs_units: {
        Row: {
          common_name: string | null
          compliance_csid: string | null
          compliance_request_id: string | null
          compliance_secret: string | null
          created_at: string
          created_by: string | null
          csid_expires_at: string | null
          csr_pem: string | null
          egs_serial: string | null
          environment: string
          id: string
          industry: string | null
          invoice_type_flags: string | null
          is_active: boolean
          label: string | null
          last_icv: number
          last_pih: string | null
          location_address: string | null
          onboarding_status: string
          org_identifier: string | null
          org_name: string | null
          org_unit: string | null
          private_key_enc: string | null
          production_csid: string | null
          production_request_id: string | null
          production_secret: string | null
          updated_at: string
        }
        Insert: {
          common_name?: string | null
          compliance_csid?: string | null
          compliance_request_id?: string | null
          compliance_secret?: string | null
          created_at?: string
          created_by?: string | null
          csid_expires_at?: string | null
          csr_pem?: string | null
          egs_serial?: string | null
          environment?: string
          id?: string
          industry?: string | null
          invoice_type_flags?: string | null
          is_active?: boolean
          label?: string | null
          last_icv?: number
          last_pih?: string | null
          location_address?: string | null
          onboarding_status?: string
          org_identifier?: string | null
          org_name?: string | null
          org_unit?: string | null
          private_key_enc?: string | null
          production_csid?: string | null
          production_request_id?: string | null
          production_secret?: string | null
          updated_at?: string
        }
        Update: {
          common_name?: string | null
          compliance_csid?: string | null
          compliance_request_id?: string | null
          compliance_secret?: string | null
          created_at?: string
          created_by?: string | null
          csid_expires_at?: string | null
          csr_pem?: string | null
          egs_serial?: string | null
          environment?: string
          id?: string
          industry?: string | null
          invoice_type_flags?: string | null
          is_active?: boolean
          label?: string | null
          last_icv?: number
          last_pih?: string | null
          location_address?: string | null
          onboarding_status?: string
          org_identifier?: string | null
          org_name?: string | null
          org_unit?: string | null
          private_key_enc?: string | null
          production_csid?: string | null
          production_request_id?: string | null
          production_secret?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "zatca_egs_units_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      zatca_submissions: {
        Row: {
          cleared_xml: string | null
          created_at: string
          egs_id: string | null
          environment: string
          error_summary: string | null
          http_status: number | null
          id: number
          invoice_id: string | null
          kind: string
          request_xml: string | null
          response_json: Json | null
          status: string | null
        }
        Insert: {
          cleared_xml?: string | null
          created_at?: string
          egs_id?: string | null
          environment: string
          error_summary?: string | null
          http_status?: number | null
          id?: never
          invoice_id?: string | null
          kind: string
          request_xml?: string | null
          response_json?: Json | null
          status?: string | null
        }
        Update: {
          cleared_xml?: string | null
          created_at?: string
          egs_id?: string | null
          environment?: string
          error_summary?: string | null
          http_status?: number | null
          id?: never
          invoice_id?: string | null
          kind?: string
          request_xml?: string | null
          response_json?: Json | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "zatca_submissions_egs_id_fkey"
            columns: ["egs_id"]
            isOneToOne: false
            referencedRelation: "zatca_egs_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zatca_submissions_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      archive_items: {
        Row: {
          created_at: string | null
          doc_type: string | null
          entity_id: string | null
          entity_type: string | null
          id: string | null
          name: string | null
          size_bytes: number | null
          uploaded_by: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      _entity_delete_perm: { Args: { p_entity: string }; Returns: string }
      app_restore: {
        Args: { p_entity: string; p_id: string }
        Returns: undefined
      }
      app_soft_delete: {
        Args: { p_entity: string; p_id: string }
        Returns: undefined
      }
      audit_redact: { Args: { p: Json }; Returns: Json }
      current_employee_role: {
        Args: never
        Returns: Database["public"]["Enums"]["app_role"]
      }
      equipment_calibration_ok: {
        Args: { p_equipment_id: string; p_on?: string }
        Returns: boolean
      }
      gen_borehole_code: { Args: { p_project_id: string }; Returns: string }
      gen_installments: {
        Args: {
          p_count: number
          p_frequency?: string
          p_invoice: string
          p_start?: string
        }
        Returns: string
      }
      gen_serial_flat: {
        Args: { p_prefix: string; p_scope: string }
        Returns: string
      }
      gen_serial_year: {
        Args: { p_prefix: string; p_scope: string }
        Returns: string
      }
      has_permission: { Args: { p_key: string }; Returns: boolean }
      is_active_employee: { Args: never; Returns: boolean }
      is_manager: { Args: never; Returns: boolean }
      issue_certificate: {
        Args: {
          p_client_id: string
          p_project_id: string
          p_snapshot: Json
          p_subject_id: string
          p_subject_serial: string
          p_subject_type: string
          p_title: string
        }
        Returns: {
          cert_number: string | null
          client_id: string | null
          content_hash: string
          created_at: string
          deleted_at: string | null
          id: string
          issued_at: string
          issued_by: string
          project_id: string | null
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          snapshot: Json
          status: Database["public"]["Enums"]["certificate_status"]
          subject_id: string | null
          subject_serial: string | null
          subject_type: string
          superseded_by: string | null
          title: string
          updated_at: string
          verify_token: string
        }
        SetofOptions: {
          from: "*"
          to: "certificates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      my_permissions: { Args: never; Returns: string[] }
      next_counter: { Args: { p_scope: string }; Returns: number }
      recompute_installment_paid: {
        Args: { p_installment: string }
        Returns: undefined
      }
      recompute_installments_for_invoice: {
        Args: { p_invoice: string }
        Returns: undefined
      }
      recompute_invoice_paid: {
        Args: { p_invoice: string }
        Returns: undefined
      }
      riyadh_today: { Args: never; Returns: string }
      revoke_certificate: {
        Args: { p_id: string; p_reason: string }
        Returns: {
          cert_number: string | null
          client_id: string | null
          content_hash: string
          created_at: string
          deleted_at: string | null
          id: string
          issued_at: string
          issued_by: string
          project_id: string | null
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          snapshot: Json
          status: Database["public"]["Enums"]["certificate_status"]
          subject_id: string | null
          subject_serial: string | null
          subject_type: string
          superseded_by: string | null
          title: string
          updated_at: string
          verify_token: string
        }
        SetofOptions: {
          from: "*"
          to: "certificates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      test_has_valid_certificate: {
        Args: { p_test_id: string }
        Returns: boolean
      }
      uptime_tick: { Args: never; Returns: undefined }
      verify_certificate: {
        Args: { p_code: string; p_ip?: string; p_ua?: string }
        Returns: Json
      }
      zatca_commit_issue: {
        Args: {
          p_egs: string
          p_env: string
          p_expected_icv: number
          p_hash: string
          p_icv: number
          p_invoice: string
          p_issue_date: string
          p_pih_used: string
          p_qr: string
          p_stamp: string
          p_uuid: string
          p_xml: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "manager" | "engineer" | "technician" | "accountant"
      certificate_status: "valid" | "revoked" | "superseded"
      client_type:
        | "individual"
        | "company"
        | "government"
        | "consultant"
        | "contractor"
      installment_status: "pending" | "partial" | "paid" | "overdue"
      invoice_status:
        | "draft"
        | "issued"
        | "partially_paid"
        | "paid"
        | "overdue"
        | "cancelled"
      payment_method:
        | "cash"
        | "bank_transfer"
        | "cheque"
        | "card"
        | "pos"
        | "other"
      project_status: "active" | "completed" | "on_hold" | "cancelled"
      request_priority: "low" | "normal" | "high" | "urgent"
      request_status:
        | "new"
        | "in_progress"
        | "under_review"
        | "completed"
        | "delivered"
        | "cancelled"
      sample_status:
        | "received"
        | "assigned"
        | "in_progress"
        | "tested"
        | "reported"
        | "disposed"
      sample_type:
        | "disturbed"
        | "undisturbed"
        | "rock_core"
        | "water"
        | "aggregate"
        | "concrete"
        | "asphalt"
        | "other"
      test_status:
        | "pending"
        | "in_progress"
        | "completed"
        | "reviewed"
        | "approved"
        | "rejected"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["manager", "engineer", "technician", "accountant"],
      certificate_status: ["valid", "revoked", "superseded"],
      client_type: [
        "individual",
        "company",
        "government",
        "consultant",
        "contractor",
      ],
      installment_status: ["pending", "partial", "paid", "overdue"],
      invoice_status: [
        "draft",
        "issued",
        "partially_paid",
        "paid",
        "overdue",
        "cancelled",
      ],
      payment_method: [
        "cash",
        "bank_transfer",
        "cheque",
        "card",
        "pos",
        "other",
      ],
      project_status: ["active", "completed", "on_hold", "cancelled"],
      request_priority: ["low", "normal", "high", "urgent"],
      request_status: [
        "new",
        "in_progress",
        "under_review",
        "completed",
        "delivered",
        "cancelled",
      ],
      sample_status: [
        "received",
        "assigned",
        "in_progress",
        "tested",
        "reported",
        "disposed",
      ],
      sample_type: [
        "disturbed",
        "undisturbed",
        "rock_core",
        "water",
        "aggregate",
        "concrete",
        "asphalt",
        "other",
      ],
      test_status: [
        "pending",
        "in_progress",
        "completed",
        "reviewed",
        "approved",
        "rejected",
      ],
    },
  },
} as const
