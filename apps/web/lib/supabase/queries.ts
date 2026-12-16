import type { SupabaseClient } from '@supabase/supabase-js';
import type { Profile, Course, Community, Notification } from '@platform/types';

export interface ConversationRecord {
  id: string;
  type: string;
  community_id: string | null;
  title: string | null;
  created_at: string;
  updated_at: string;
}

export interface DirectMessageRecord {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface SupabaseQueryResult<T> {
  data: T | null;
  error: string | null;
}

/**
 * Typed, RLS-aware Supabase database & storage helpers.
 * Accepts either a browser SupabaseClient (anon key + user session)
 * or a server SupabaseClient (cookie-scoped user session).
 * Never uses service-role credentials.
 */
export async function fetchProfileById(
  supabase: SupabaseClient,
  userId: string
): Promise<SupabaseQueryResult<Profile>> {
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id, username, display_name, avatar_url, bio, headline, role, verification_status, skills, github_url, linkedin_url, website_url, is_banned, preferred_language, age_bracket, is_private, messaging_permission, is_tombstoned, created_at, updated_at'
    )
    .eq('id', userId)
    .maybeSingle();

  return {
    data: (data as Profile | null) ?? null,
    error: error ? error.message : null,
  };
}

export async function updateOwnProfileSettings(
  supabase: SupabaseClient,
  userId: string,
  updates: Partial<
    Pick<
      Profile,
      | 'display_name'
      | 'headline'
      | 'bio'
      | 'skills'
      | 'github_url'
      | 'linkedin_url'
      | 'website_url'
      | 'preferred_language'
    >
  >
): Promise<SupabaseQueryResult<Profile>> {
  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select()
    .maybeSingle();

  return {
    data: (data as Profile | null) ?? null,
    error: error ? error.message : null,
  };
}

export async function fetchPublishedCourses(
  supabase: SupabaseClient,
  limit = 24
): Promise<SupabaseQueryResult<Course[]>> {
  const { data, error } = await supabase
    .from('courses')
    .select(
      'id, instructor_id, title, slug, description, summary, thumbnail_url, level, tier, price_cents, currency, language, is_published, enrolled_count, rating, reviews_count, created_at, updated_at'
    )
    .eq('is_published', true)
    .order('created_at', { ascending: false })
    .limit(limit);

  return {
    data: (data as Course[] | null) ?? null,
    error: error ? error.message : null,
  };
}

export async function fetchPublicCommunities(
  supabase: SupabaseClient,
  limit = 24
): Promise<SupabaseQueryResult<Community[]>> {
  const { data, error } = await supabase
    .from('communities')
    .select(
      'id, creator_id, name, slug, description, icon_url, banner_url, is_private, member_count, created_at, updated_at'
    )
    .order('member_count', { ascending: false })
    .limit(limit);

  return {
    data: (data as Community[] | null) ?? null,
    error: error ? error.message : null,
  };
}

export async function fetchUserNotifications(
  supabase: SupabaseClient,
  userId: string,
  limit = 30
): Promise<SupabaseQueryResult<Notification[]>> {
  const { data, error } = await supabase
    .from('notifications')
    .select('id, recipient_id, actor_id, type, resource_path, content, is_read, template_key, template_params, created_at')
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  return {
    data: (data as Notification[] | null) ?? null,
    error: error ? error.message : null,
  };
}

export async function fetchUserConversations(
  supabase: SupabaseClient,
  limit = 20
): Promise<SupabaseQueryResult<ConversationRecord[]>> {
  const { data, error } = await supabase
    .from('conversations')
    .select('id, type, community_id, title, created_at, updated_at')
    .order('updated_at', { ascending: false })
    .limit(limit);

  return {
    data: (data as ConversationRecord[] | null) ?? null,
    error: error ? error.message : null,
  };
}

export async function fetchConversationMessages(
  supabase: SupabaseClient,
  conversationId: string,
  limit = 50
): Promise<SupabaseQueryResult<DirectMessageRecord[]>> {
  const { data, error } = await supabase
    .from('messages')
    .select('id, conversation_id, sender_id, content, created_at, updated_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(limit);

  return {
    data: (data as DirectMessageRecord[] | null) ?? null,
    error: error ? error.message : null,
  };
}

/**
 * Uploads an avatar image into the RLS-protected `avatars` storage bucket
 * scoped to the authenticated user's folder (`{userId}/{filename}`).
 */
export async function uploadUserAvatar(
  supabase: SupabaseClient,
  userId: string,
  file: File
): Promise<SupabaseQueryResult<string>> {
  const sanitizedExt = (file.name.split('.').pop() || 'png').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'png';
  const objectPath = `${userId}/avatar-${Date.now()}.${sanitizedExt}`;

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(objectPath, file, {
      upsert: true,
      contentType: file.type || 'image/png',
    });

  if (uploadError) {
    return { data: null, error: uploadError.message };
  }

  const { data: publicUrlData } = supabase.storage.from('avatars').getPublicUrl(objectPath);
  return {
    data: publicUrlData.publicUrl,
    error: null,
  };
}
