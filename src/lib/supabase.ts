import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { BlueprintPlan } from "@/types/studio";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return cachedClient;
}

export async function signInWithGoogle(): Promise<{ error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { error: "Cloud authentication is not configured yet." };
  }
  const { error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo:
        typeof window !== "undefined" ? window.location.origin : undefined,
    },
  });
  return error ? { error: error.message } : {};
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { error: "Cloud authentication is not configured yet." };
  }
  const { error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  return error ? { error: error.message } : {};
}

export async function signUpWithEmail(
  email: string,
  password: string,
  fullName: string
): Promise<{ needsConfirmation?: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { error: "Cloud authentication is not configured yet." };
  }
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { full_name: fullName.trim() || "Circular Maker" },
      emailRedirectTo:
        typeof window !== "undefined" ? window.location.origin : undefined,
    },
  });
  if (error) return { error: error.message };
  return { needsConfirmation: !data.session };
}

export async function signOutUser(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function fetchUserProfile(userId: string): Promise<{
  display_name: string;
  avatar_url: string | null;
  language: "en" | "ar";
} | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client
    .from("profiles")
    .select("display_name, avatar_url, language")
    .eq("id", userId)
    .maybeSingle();
  return data;
}

export async function upsertUserProfile(
  userId: string,
  displayName: string,
  language: "en" | "ar",
  avatarUrl?: string | null
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  const payload: {
    id: string;
    display_name: string;
    language: "en" | "ar";
    updated_at: string;
    avatar_url?: string | null;
  } = {
    id: userId,
    display_name: displayName,
    language,
    updated_at: new Date().toISOString(),
  };
  if (avatarUrl !== undefined) {
    payload.avatar_url = avatarUrl;
  }
  const { error } = await client.from("profiles").upsert(payload);
  return !error;
}

export async function fetchSavedBlueprintsFromDb(
  userId: string
): Promise<BlueprintPlan[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data } = await client
    .from("saved_blueprints")
    .select(
      "id, project_title, difficulty, estimated_time_min, safety_status, items_detected, steps, impact_metrics, tools_required, finishing_tips, best_finish_prompt, preview_image, created_at"
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (!data) return [];
  return data.map((row) => ({
    id: row.id as string,
    project_title: row.project_title as string,
    difficulty: (row.difficulty as BlueprintPlan["difficulty"]) || "Easy",
    estimated_time_min: (row.estimated_time_min as number) || 15,
    safety_status: (row.safety_status as BlueprintPlan["safety_status"]) || {
      is_safe: true,
      badge: "Safety Checked",
      warning: "",
    },
    items_detected:
      (row.items_detected as BlueprintPlan["items_detected"]) || [],
    steps: (row.steps as BlueprintPlan["steps"]) || [],
    impact_metrics: (row.impact_metrics as BlueprintPlan["impact_metrics"]) || {
      waste_diverted_g: 350,
      co2_prevented_g: 900,
      estimated_value_saved_egp: 150,
    },
    tools_required: (row.tools_required as string[]) || [],
    finishing_tips: (row.finishing_tips as string[]) || [],
    best_finish_prompt: (row.best_finish_prompt as string) || "",
    sourceMaterial:
      (row.items_detected as BlueprintPlan["items_detected"])?.[0]?.material ||
      "Recycled Material",
    toolLevel: "Scissors + Glue",
    goal: "Auto",
    previewImage:
      (row.preview_image as string) || "/images/market-denim-organizer.jpg",
    createdAt: new Date(row.created_at as string).toLocaleDateString(),
    isLiveAi: true,
  }));
}

export async function saveBlueprintToDb(
  userId: string,
  plan: BlueprintPlan
): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client
    .from("saved_blueprints")
    .insert({
      user_id: userId,
      project_title: plan.project_title,
      difficulty: plan.difficulty,
      estimated_time_min: plan.estimated_time_min,
      safety_status: plan.safety_status,
      items_detected: plan.items_detected,
      steps: plan.steps,
      impact_metrics: plan.impact_metrics,
      tools_required: plan.tools_required,
      finishing_tips: plan.finishing_tips,
      best_finish_prompt: plan.best_finish_prompt,
      preview_image: plan.previewImage.startsWith("data:")
        ? "/images/market-denim-organizer.jpg"
        : plan.previewImage,
    })
    .select("id")
    .maybeSingle();

  if (error || !data) return null;
  return data.id as string;
}

const LOCAL_FEEDBACK_LOG_KEY = "circular_studio_feedback_log_v1";

export async function submitBlueprintFeedbackToDb(params: {
  blueprintId?: string | null;
  userId: string | null;
  projectTitle: string;
  rating: number;
  note?: string;
  tags?: string[];
}): Promise<boolean> {
  const cleanTags = (params.tags ?? []).map((t) => t.trim()).filter(Boolean);
  const cleanNote = params.note?.trim() || "";
  const formattedNote =
    cleanTags.length > 0
      ? `[Tags: ${cleanTags.join(", ")}]${cleanNote ? ` ${cleanNote}` : ""}`
      : cleanNote || null;

  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(LOCAL_FEEDBACK_LOG_KEY);
      const prev = raw ? (JSON.parse(raw) as unknown[]) : [];
      const next = [
        {
          project_title: params.projectTitle,
          rating: params.rating,
          tags: cleanTags,
          note: cleanNote,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ].slice(0, 40);
      window.localStorage.setItem(LOCAL_FEEDBACK_LOG_KEY, JSON.stringify(next));
    } catch {
      // Ignore localStorage fallback write failure
    }
  }

  const client = getSupabaseClient();
  if (!client) return false;
  const { error } = await client.from("blueprint_feedback").insert({
    blueprint_id: params.blueprintId || null,
    user_id: params.userId,
    project_title: params.projectTitle,
    rating: params.rating,
    note: formattedNote,
  });
  return !error;
}
