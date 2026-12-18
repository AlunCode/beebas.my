// Auto-generated from live Supabase schema

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type debt_type = "personal_loan" | "credit_card" | "ptptn" | "car_loan" | "home_loan" | "bnpl" | "aeon_credit" | "other"
export type milestone_type = "first_debt_paid" | "halfway_point" | "streak_3_months" | "streak_6_months" | "streak_12_months" | "all_debts_paid"
export type subscription_status = "free" | "pro" | "cancelled" | "pro_lifetime" | "planner_monthly" | "planner_annual"
export type user_role = "individual" | "planner"
export type billing_event_status = "received" | "processed" | "failed" | "ignored"
export type sharing_audit_event_type =
  | "invite_created"
  | "invite_accepted"
  | "invite_revoked"
  | "invite_expired"
  | "unlinked"

export interface Database {
  public: {
    Tables: {
      billing_events: {
        Row: {
          stripe_event_id: string
          type: string
          livemode: boolean
          object_id: string | null
          received_at: string
          processed_at: string | null
          status: billing_event_status
          error: string | null
          email_sent: boolean
        }
        Insert: {
          stripe_event_id: string
          type: string
          livemode?: boolean
          object_id?: string | null
          received_at?: string
          processed_at?: string | null
          status?: billing_event_status
          error?: string | null
          email_sent?: boolean
        }
        Update: {
          stripe_event_id?: string
          type?: string
          livemode?: boolean
          object_id?: string | null
          received_at?: string
          processed_at?: string | null
          status?: billing_event_status
          error?: string | null
          email_sent?: boolean
        }
        Relationships: []
      }
      couple_invites: {
        Row: {
          id: string
          inviter_id: string
          token_hash: string
          invitee_email_hash: string | null
          created_at: string
          expires_at: string
          consumed_at: string | null
          consumed_by: string | null
          revoked_at: string | null
        }
        Insert: {
          id?: string
          inviter_id: string
          token_hash: string
          invitee_email_hash?: string | null
          created_at?: string
          expires_at: string
          consumed_at?: string | null
          consumed_by?: string | null
          revoked_at?: string | null
        }
        Update: {
          id?: string
          inviter_id?: string
          token_hash?: string
          invitee_email_hash?: string | null
          created_at?: string
          expires_at?: string
          consumed_at?: string | null
          consumed_by?: string | null
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'couple_invites_inviter_id_fkey'
            columns: ['inviter_id']
            isOneToOne: false
            referencedRelation: 'users'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'couple_invites_consumed_by_fkey'
            columns: ['consumed_by']
            isOneToOne: false
            referencedRelation: 'users'
            referencedColumns: ['id']
          },
        ]
      }
      sharing_audit_events: {
        Row: {
          id: string
          event_type: sharing_audit_event_type
          actor_id: string
          subject_id: string | null
          created_at: string
          metadata: Json
        }
        Insert: {
          id?: string
          event_type: sharing_audit_event_type
          actor_id: string
          subject_id?: string | null
          created_at?: string
          metadata?: Json
        }
        Update: {
          id?: string
          event_type?: sharing_audit_event_type
          actor_id?: string
          subject_id?: string | null
          created_at?: string
          metadata?: Json
        }
        Relationships: [
          {
            foreignKeyName: 'sharing_audit_events_actor_id_fkey'
            columns: ['actor_id']
            isOneToOne: false
            referencedRelation: 'users'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sharing_audit_events_subject_id_fkey'
            columns: ['subject_id']
            isOneToOne: false
            referencedRelation: 'users'
            referencedColumns: ['id']
          },
        ]
      }
      rate_limits: {
        Row: {
          key: string
          window_started_at: string
          count: number
          expires_at: string
        }
        Insert: {
          key: string
          window_started_at?: string
          count?: number
          expires_at: string
        }
        Update: {
          key?: string
          window_started_at?: string
          count?: number
          expires_at?: string
        }
        Relationships: []
      }
      lifetime_reservations: {
        Row: {
          id: string
          user_id: string
          created_at: string
          expires_at: string
        }
        Insert: {
          id?: string
          user_id: string
          created_at?: string
          expires_at: string
        }
        Update: {
          id?: string
          user_id?: string
          created_at?: string
          expires_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lifetime_reservations_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'users'
            referencedColumns: ['id']
          }
        ]
      }
      digest_sends: {
        Row: {
          user_id: string
          period: string
          status: string
          attempts: number
          last_error: string | null
          sent_at: string | null
          created_at: string
        }
        Insert: {
          user_id: string
          period: string
          status?: string
          attempts?: number
          last_error?: string | null
          sent_at?: string | null
          created_at?: string
        }
        Update: {
          user_id?: string
          period?: string
          status?: string
          attempts?: number
          last_error?: string | null
          sent_at?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'digest_sends_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'users'
            referencedColumns: ['id']
          },
        ]
      }
      debts: {
        Row: {
          id: string
          user_id: string
          name: string
          balance: number
          interest_rate: number
          minimum_payment: number
          debt_type: debt_type
          original_balance: number | null
          custom_category: string | null
          client_id: string | null
          archived_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          balance: number
          interest_rate: number
          minimum_payment: number
          debt_type?: debt_type
          original_balance?: number | null
          custom_category?: string | null
          client_id?: string | null
          archived_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          balance?: number
          interest_rate?: number
          minimum_payment?: number
          debt_type?: debt_type
          original_balance?: number | null
          custom_category?: string | null
          client_id?: string | null
          archived_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      milestones: {
        Row: {
          id: string
          user_id: string
          type: milestone_type
          achieved_at: string
          debt_id: string | null
          client_id: string | null
        }
        Insert: {
          id?: string
          user_id: string
          type: milestone_type
          achieved_at?: string
          debt_id?: string | null
          client_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          type?: milestone_type
          achieved_at?: string
          debt_id?: string | null
          client_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          id: string
          debt_id: string
          user_id: string
          amount: number
          payment_date: string
          notes: string | null
          client_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          debt_id: string
          user_id: string
          amount: number
          payment_date: string
          notes?: string | null
          client_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          debt_id?: string
          user_id?: string
          amount?: number
          payment_date?: string
          notes?: string | null
          client_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      users: {
        Row: {
          id: string
          email: string
          stripe_customer_id: string | null
          subscription_status: subscription_status
          partner_id: string | null
          couple_invite_code: string | null
          couple_invitee: boolean
          digest_opted_out: boolean
          digest_last_sent: string | null
          role: user_role
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          email: string
          stripe_customer_id?: string | null
          subscription_status?: subscription_status
          partner_id?: string | null
          couple_invite_code?: string | null
          couple_invitee?: boolean
          digest_opted_out?: boolean
          digest_last_sent?: string | null
          role?: user_role
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          stripe_customer_id?: string | null
          subscription_status?: subscription_status
          partner_id?: string | null
          couple_invite_code?: string | null
          couple_invitee?: boolean
          digest_opted_out?: boolean
          digest_last_sent?: string | null
          role?: user_role
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      clients: {
        Row: {
          id: string
          planner_id: string
          name: string
          email: string
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          planner_id: string
          name: string
          email: string
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          planner_id?: string
          name?: string
          email?: string
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_planner_id_fkey"
            columns: ["planner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: {
      couple_invites_public: {
        Row: {
          id: string
          inviter_id: string
          created_at: string
          expires_at: string
          consumed_at: string | null
          consumed_by: string | null
          revoked_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'couple_invites_inviter_id_fkey'
            columns: ['inviter_id']
            isOneToOne: false
            referencedRelation: 'users'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'couple_invites_consumed_by_fkey'
            columns: ['consumed_by']
            isOneToOne: false
            referencedRelation: 'users'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Functions: {
      lookup_inviter: {
        Args: { invite_code: string }
        Returns: {
          id: string
          email: string
          partner_id: string | null
          subscription_status: subscription_status
        }[]
      }
      link_couple: {
        Args: { inviter_id: string } | { p_token_hash: string; p_caller_email_hash: string }
        Returns: string
      }
      create_couple_invite: {
        Args: { p_inviter: string; p_token_hash: string; p_invitee_email_hash?: string }
        Returns: string
      }
      lookup_inviter_by_token: {
        Args: { p_token_hash: string; p_caller_email_hash: string }
        Returns: { id: string; email: string }[]
      }
      revoke_couple_invite: {
        Args: Record<string, never>
        Returns: boolean
      }
      unlink_couple: {
        Args: Record<string, never>
        Returns: undefined
      }
      couple_invite_blocked_for_email: {
        Args: { target_email: string }
        Returns: boolean
      }
      purge_billing_events: {
        Args: { p_retention?: string }
        Returns: number
      }
      get_partner_profile: {
        Args: Record<string, never>
        Returns: { id: string; email: string }[]
      }
      rate_limit_hit: {
        Args: { p_key: string; p_limit: number; p_window_sec: number }
        Returns: { allowed: boolean; retry_after_sec: number }[]
      }
      reserve_lifetime_slot: {
        Args: { p_ttl_seconds?: number }
        Returns: boolean
      }
      confirm_lifetime_reservation: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      release_lifetime_reservation: {
        Args: { p_user_id: string }
        Returns: void
      }
      get_lifetime_cap_state: {
        Args: Record<string, never>
        Returns: {
          lifetime_purchasers: number
          inflight_reservations: number
          remaining: number
          sold_out: boolean
        }[]
      }
    }
    CompositeTypes: Record<string, never>
    Enums: {
      debt_type: "personal_loan" | "credit_card" | "ptptn" | "car_loan" | "home_loan" | "bnpl" | "aeon_credit" | "other"
      milestone_type: "first_debt_paid" | "halfway_point" | "streak_3_months" | "streak_6_months" | "streak_12_months" | "all_debts_paid"
      subscription_status: "free" | "pro" | "cancelled" | "pro_lifetime" | "planner_monthly" | "planner_annual"
      user_role: "individual" | "planner"
    }
  }
}
