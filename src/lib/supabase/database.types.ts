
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
            "attempts": {
                  Row: {
                    "code": string | null,"content_hash": string,"created_at": string,"id": number,"item_id": string,"kind": string,"language": string | null,"legacy_id": number | null,"lesson_id": string,"passed": boolean,"selected": (number)[] | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string | null,"content_hash": string,"created_at"?: string,"id"?: never,"item_id": string,"kind": string,"language"?: string | null,"legacy_id"?: number | null,"lesson_id": string,"passed": boolean,"selected"?: (number)[] | null,"user_id": string
                  }
                  Update: {
                    "code"?: string | null,"content_hash"?: string,"created_at"?: string,"id"?: never,"item_id"?: string,"kind"?: string,"language"?: string | null,"legacy_id"?: number | null,"lesson_id"?: string,"passed"?: boolean,"selected"?: (number)[] | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"completions": {
                  Row: {
                    "earned_at": string,"item_id": string,"kind": string,"lesson_id": string,"undone": boolean,"updated_at": string,"user_id": string,"xp": number
                  }
                  ComputedFields: never
                  Insert: {
                    "earned_at"?: string,"item_id": string,"kind": string,"lesson_id": string,"undone"?: boolean,"updated_at"?: string,"user_id": string,"xp": number
                  }
                  Update: {
                    "earned_at"?: string,"item_id"?: string,"kind"?: string,"lesson_id"?: string,"undone"?: boolean,"updated_at"?: string,"user_id"?: string,"xp"?: number
                  }
                  Relationships: [
                    
                  ]
                },"exercise_attempts": {
                  Row: {
                    "code": string,"created_at": string,"exercise_id": string,"id": number,"language": string,"lesson_slug": string,"module_slug": string,"passed": boolean | null,"passed_count": number,"tests_hash": string,"total_count": number,"track_slug": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"exercise_id": string,"id"?: never,"language": string,"lesson_slug": string,"module_slug": string,"passed"?: never,"passed_count": number,"tests_hash": string,"total_count": number,"track_slug": string,"user_id": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"exercise_id"?: string,"id"?: never,"language"?: string,"lesson_slug"?: string,"module_slug"?: string,"passed"?: never,"passed_count"?: number,"tests_hash"?: string,"total_count"?: number,"track_slug"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lesson_progress": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"lesson_slug": string,"module_slug": string,"status": string,"track_slug": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"lesson_slug": string,"module_slug": string,"status"?: string,"track_slug": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"lesson_slug"?: string,"module_slug"?: string,"status"?: string,"track_slug"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"display_name": string | null,"id": string,"leaderboard_opt_in": boolean,"preferred_language": string | null,"timezone": string | null,"updated_at": string,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"display_name"?: string | null,"id": string,"leaderboard_opt_in"?: boolean,"preferred_language"?: string | null,"timezone"?: string | null,"updated_at"?: string,"username": string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"display_name"?: string | null,"id"?: string,"leaderboard_opt_in"?: boolean,"preferred_language"?: string | null,"timezone"?: string | null,"updated_at"?: string,"username"?: string
                  }
                  Relationships: [
                    
                  ]
                },"quiz_answers": {
                  Row: {
                    "correct": boolean,"created_at": string,"id": number,"key_hash": string,"lesson_slug": string,"module_slug": string,"option_count": number,"question_id": string,"selected": (number)[],"track_slug": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "correct": boolean,"created_at"?: string,"id"?: never,"key_hash": string,"lesson_slug": string,"module_slug": string,"option_count": number,"question_id": string,"selected": (number)[],"track_slug": string,"user_id": string
                  }
                  Update: {
                    "correct"?: boolean,"created_at"?: string,"id"?: never,"key_hash"?: string,"lesson_slug"?: string,"module_slug"?: string,"option_count"?: number,"question_id"?: string,"selected"?: (number)[],"track_slug"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_achievements": {
                  Row: {
                    "achievement_id": string,"earned_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "achievement_id": string,"earned_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "achievement_id"?: string,"earned_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"xp_events": {
                  Row: {
                    "amount": number,"created_at": string,"exercise_id": string | null,"id": number,"lesson_slug": string,"module_slug": string,"question_id": string | null,"reason": string,"track_slug": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"exercise_id"?: string | null,"id"?: never,"lesson_slug": string,"module_slug": string,"question_id"?: string | null,"reason": string,"track_slug": string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"exercise_id"?: string | null,"id"?: never,"lesson_slug"?: string,"module_slug"?: string,"question_id"?: string | null,"reason"?: string,"track_slug"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "backfill_progress":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"completion_kind":
{ Args: { "p_reason": string }; Returns: string
                           },
"get_latest_attempts":
{ Args: { "p_lesson_id": string }; Returns: {
              "code": string,"content_hash": string,"item_id": string,"kind": string,"language": string,"selected": (number)[]
            }[]
                           },
"get_my_streaks":
{ Args: Record<PropertyKey, never>; Returns: {
              "current_streak": number,"longest_streak": number
            }[]
                           },
"get_my_xp":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"get_public_activity":
{ Args: { "p_username": string }; Returns: {
              "current_streak": number,"longest_streak": number,"today": string,"xp_by_day": Json
            }[]
                           },
"get_public_badges":
{ Args: { "p_username": string }; Returns: {
              "achievement_id": string,"earned_on": string
            }[]
                           },
"get_public_profile":
{ Args: { "p_username": string }; Returns: {
              "avatar_url": string,"created_at": string,"display_name": string,"username": string,"xp": number
            }[]
                           },
"get_weekly_leaderboard":
{ Args: { "p_limit"?: number }; Returns: {
              "display_name": string,"rank": number,"username": string,"weekly_xp": number
            }[]
                           },
"is_timezone":
{ Args: { "p_name": string }; Returns: boolean
                           },
"item_xp":
{ Args: { "p_kind": string }; Returns: number
                           },
"legacy_lesson_completed":
{ Args: { "p_lesson_slug": string,"p_user_id": string }; Returns: boolean
                           },
"progress_differences":
{ Args: Record<PropertyKey, never>; Returns: {
              "measure": string,"new_value": string,"old_value": string,"user_id": string
            }[]
                           },
"record_exercise_attempt":
{ Args: { "p_code": string,"p_exercise_id": string,"p_language": string,"p_lesson_slug": string,"p_module_slug": string,"p_passed_count": number,"p_tests_hash": string,"p_total_count": number,"p_track_slug": string }; Returns: boolean
                           },
"record_quiz_answer":
{ Args: { "p_correct": boolean,"p_key_hash": string,"p_lesson_slug": string,"p_module_slug": string,"p_option_count": number,"p_question_id": string,"p_selected": (number)[],"p_track_slug": string }; Returns: boolean
                           },
"set_lesson_completed":
{ Args: { "p_completed": boolean,"p_lesson_id": string,"p_user_id": string }; Returns: undefined
                           },
"submit_attempt":
{ Args: { "p_code"?: string,"p_content_hash": string,"p_item_id": string,"p_kind": string,"p_language"?: string,"p_lesson_id": string,"p_lesson_items": Json,"p_passed": boolean,"p_selected"?: (number)[],"p_user_id": string }; Returns: undefined
                           },
"sync_lesson_undone":
{ Args: { "p_lesson_slug": string,"p_user_id": string }; Returns: undefined
                           },
"user_streaks":
{ Args: { "p_user_id": string }; Returns: {
              "current_streak": number,"longest_streak": number,"today": string
            }[]
                           },
"username_available":
{ Args: { "p_username": string }; Returns: boolean
                           },
"username_base":
{ Args: { "email": string }; Returns: string
                           },
"xp_amount":
{ Args: { "p_reason": string }; Returns: number
                           },
"xp_by_day":
{ Args: { "p_user_id": string }; Returns: {
              "day": string,"xp": number
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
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
            
          }
        }
} as const
