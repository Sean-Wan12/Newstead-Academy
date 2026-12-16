// Generated from the Lumio-CA Supabase project. Regenerate after schema changes.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      attendance_logs: {
        Row: {
          check_in_at: string | null
          check_out_at: string | null
          checked_in_by: string | null
          checked_out_by: string | null
          child_id: string
          classroom_id: string | null
          created_at: string
          date: string
          id: string
          location_id: string
          status: Database["public"]["Enums"]["attendance_status"]
        }
        ComputedFields: never
        Insert: {
          check_in_at?: string | null
          check_out_at?: string | null
          checked_in_by?: string | null
          checked_out_by?: string | null
          child_id: string
          classroom_id?: string | null
          created_at?: string
          date?: string
          id?: string
          location_id?: string // filled from the child by a database trigger
          status?: Database["public"]["Enums"]["attendance_status"]
        }
        Update: {
          check_in_at?: string | null
          check_out_at?: string | null
          checked_in_by?: string | null
          checked_out_by?: string | null
          child_id?: string
          classroom_id?: string | null
          created_at?: string
          date?: string
          id?: string
          location_id?: string
          status?: Database["public"]["Enums"]["attendance_status"]
        }
        Relationships: [
          { foreignKeyName: "attendance_logs_checked_in_by_fkey"; columns: ["checked_in_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "attendance_logs_checked_out_by_fkey"; columns: ["checked_out_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "attendance_logs_child_id_fkey"; columns: ["child_id"]; isOneToOne: false; referencedRelation: "children"; referencedColumns: ["id"] },
          { foreignKeyName: "attendance_logs_classroom_id_fkey"; columns: ["classroom_id"]; isOneToOne: false; referencedRelation: "classrooms"; referencedColumns: ["id"] },
          { foreignKeyName: "attendance_logs_location_id_fkey"; columns: ["location_id"]; isOneToOne: false; referencedRelation: "locations"; referencedColumns: ["id"] },
        ]
      }
      child_contacts: {
        Row: {
          can_pick_up: boolean
          child_id: string
          created_at: string
          email: string | null
          id: string
          is_emergency: boolean
          location_id: string
          name: string
          phone: string | null
          relationship: string | null
        }
        ComputedFields: never
        Insert: {
          can_pick_up?: boolean
          child_id: string
          created_at?: string
          email?: string | null
          id?: string
          is_emergency?: boolean
          location_id?: string // filled from the child by a database trigger
          name: string
          phone?: string | null
          relationship?: string | null
        }
        Update: {
          can_pick_up?: boolean
          child_id?: string
          created_at?: string
          email?: string | null
          id?: string
          is_emergency?: boolean
          location_id?: string
          name?: string
          phone?: string | null
          relationship?: string | null
        }
        Relationships: [
          { foreignKeyName: "child_contacts_child_id_fkey"; columns: ["child_id"]; isOneToOne: false; referencedRelation: "children"; referencedColumns: ["id"] },
          { foreignKeyName: "child_contacts_location_id_fkey"; columns: ["location_id"]; isOneToOne: false; referencedRelation: "locations"; referencedColumns: ["id"] },
        ]
      }
      children: {
        Row: {
          allergies: string | null
          avatar_url: string | null
          classroom_id: string | null
          created_at: string
          dob: string
          end_date: string | null
          first_name: string
          id: string
          is_active: boolean
          last_name: string
          location_id: string
          medical_notes: string | null
          start_date: string | null
        }
        ComputedFields: never
        Insert: {
          allergies?: string | null
          avatar_url?: string | null
          classroom_id?: string | null
          created_at?: string
          dob: string
          end_date?: string | null
          first_name: string
          id?: string
          is_active?: boolean
          last_name: string
          location_id: string
          medical_notes?: string | null
          start_date?: string | null
        }
        Update: {
          allergies?: string | null
          avatar_url?: string | null
          classroom_id?: string | null
          created_at?: string
          dob?: string
          end_date?: string | null
          first_name?: string
          id?: string
          is_active?: boolean
          last_name?: string
          location_id?: string
          medical_notes?: string | null
          start_date?: string | null
        }
        Relationships: [
          { foreignKeyName: "children_classroom_id_fkey"; columns: ["classroom_id"]; isOneToOne: false; referencedRelation: "classrooms"; referencedColumns: ["id"] },
          { foreignKeyName: "children_location_id_fkey"; columns: ["location_id"]; isOneToOne: false; referencedRelation: "locations"; referencedColumns: ["id"] },
        ]
      }
      classrooms: {
        Row: {
          age_group: string
          created_at: string
          id: string
          location_id: string
          max_ratio: number
          name: string
        }
        ComputedFields: never
        Insert: {
          age_group: string
          created_at?: string
          id?: string
          location_id: string
          max_ratio: number
          name: string
        }
        Update: {
          age_group?: string
          created_at?: string
          id?: string
          location_id?: string
          max_ratio?: number
          name?: string
        }
        Relationships: [
          { foreignKeyName: "classrooms_location_id_fkey"; columns: ["location_id"]; isOneToOne: false; referencedRelation: "locations"; referencedColumns: ["id"] },
        ]
      }
      daily_activities: {
        Row: {
          activity_type: Database["public"]["Enums"]["activity_type"]
          child_id: string
          classroom_id: string | null
          details: Json
          id: string
          location_id: string
          logged_at: string
          logged_by: string
          media_urls: string[]
          notes: string | null
        }
        ComputedFields: never
        Insert: {
          activity_type: Database["public"]["Enums"]["activity_type"]
          child_id: string
          classroom_id?: string | null
          details?: Json
          id?: string
          location_id?: string // filled from the child by a database trigger
          logged_at?: string
          logged_by?: string
          media_urls?: string[]
          notes?: string | null
        }
        Update: {
          activity_type?: Database["public"]["Enums"]["activity_type"]
          child_id?: string
          classroom_id?: string | null
          details?: Json
          id?: string
          location_id?: string
          logged_at?: string
          logged_by?: string
          media_urls?: string[]
          notes?: string | null
        }
        Relationships: [
          { foreignKeyName: "daily_activities_child_id_fkey"; columns: ["child_id"]; isOneToOne: false; referencedRelation: "children"; referencedColumns: ["id"] },
          { foreignKeyName: "daily_activities_classroom_id_fkey"; columns: ["classroom_id"]; isOneToOne: false; referencedRelation: "classrooms"; referencedColumns: ["id"] },
          { foreignKeyName: "daily_activities_location_id_fkey"; columns: ["location_id"]; isOneToOne: false; referencedRelation: "locations"; referencedColumns: ["id"] },
          { foreignKeyName: "daily_activities_logged_by_fkey"; columns: ["logged_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      }
      locations: {
        Row: {
          address: string | null
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          address?: string | null
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      parent_children: {
        Row: {
          child_id: string
          parent_id: string
          relationship: string | null
        }
        ComputedFields: never
        Insert: {
          child_id: string
          parent_id: string
          relationship?: string | null
        }
        Update: {
          child_id?: string
          parent_id?: string
          relationship?: string | null
        }
        Relationships: [
          { foreignKeyName: "parent_children_child_id_fkey"; columns: ["child_id"]; isOneToOne: false; referencedRelation: "children"; referencedColumns: ["id"] },
          { foreignKeyName: "parent_children_parent_id_fkey"; columns: ["parent_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          location_id: string | null
          role: Database["public"]["Enums"]["user_role"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          location_id?: string | null
          role?: Database["public"]["Enums"]["user_role"]
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          location_id?: string | null
          role?: Database["public"]["Enums"]["user_role"]
        }
        Relationships: [
          { foreignKeyName: "profiles_location_id_fkey"; columns: ["location_id"]; isOneToOne: false; referencedRelation: "locations"; referencedColumns: ["id"] },
        ]
      }
      staff_shifts: {
        Row: {
          classroom_id: string
          date: string
          ended_at: string | null
          id: string
          location_id: string
          profile_id: string
          started_at: string
        }
        ComputedFields: never
        Insert: {
          classroom_id: string
          date?: string
          ended_at?: string | null
          id?: string
          location_id?: string // filled from the classroom by a database trigger
          profile_id?: string
          started_at?: string
        }
        Update: {
          classroom_id?: string
          date?: string
          ended_at?: string | null
          id?: string
          location_id?: string
          profile_id?: string
          started_at?: string
        }
        Relationships: [
          { foreignKeyName: "staff_shifts_classroom_id_fkey"; columns: ["classroom_id"]; isOneToOne: false; referencedRelation: "classrooms"; referencedColumns: ["id"] },
          { foreignKeyName: "staff_shifts_location_id_fkey"; columns: ["location_id"]; isOneToOne: false; referencedRelation: "locations"; referencedColumns: ["id"] },
          { foreignKeyName: "staff_shifts_profile_id_fkey"; columns: ["profile_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      }
    }
    Views: { [_ in never]: never }
    Functions: { [_ in never]: never }
    Enums: {
      activity_type: "meal" | "nap" | "bathroom" | "photo" | "note" | "incident"
      attendance_status: "present" | "absent" | "checked_out"
      user_role: "admin" | "director" | "teacher" | "parent"
    }
    CompositeTypes: { [_ in never]: never }
  }
}

type PublicSchema = Database["public"]
export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"]
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T]
export type Role = Enums<"user_role">
