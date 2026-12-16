import { UserRole } from './roles.js';
import type { SafetyReportSeverity } from './privacy.js';
import type { SupportedLanguage } from './i18n.js';

export type VerificationStatus = 'NONE' | 'PENDING' | 'VERIFIED' | 'REJECTED';

export type PostType =
  | 'ARTICLE'
  | 'TUTORIAL'
  | 'QUESTION'
  | 'SNIPPET'
  | 'PROJECT_SHOWCASE';

export type PostStatus =
  | 'DRAFT'
  | 'PUBLISHED'
  | 'ARCHIVED'
  | 'REMOVED';

export type InteractionType =
  | 'UPVOTE_INSIGHTFUL'
  | 'BOOKMARK'
  | 'ENDORSE_ACCURACY';

export type NotificationType =
  | 'NEW_COMMENT'
  | 'POST_UPVOTE'
  | 'COURSE_MILESTONE'
  | 'SYSTEM_ALERT'
  | 'NEW_MESSAGE'
  | 'COMMUNITY_INVITE'
  | 'NEW_FOLLOWER'
  | 'ACCURACY_ENDORSEMENT';

export type ReportTarget =
  | 'POST'
  | 'COMMENT'
  | 'USER'
  | 'COMMUNITY'
  | 'MESSAGE';

export type ReportCategory =
  | 'HARASSMENT'
  | 'INAPPROPRIATE_CONTACT'
  | 'IMPERSONATION'
  | 'UNSAFE_CONTENT'
  | 'PRIVACY_VIOLATION'
  | 'SPAM'
  | 'SUSPICIOUS_ACTIVITY'
  | 'OTHER';

export type ReportStatus =
  | 'NEW'
  | 'TRIAGED'
  | 'UNDER_REVIEW'
  | 'ACTION_REQUIRED'
  | 'PENDING'
  | 'INVESTIGATING'
  | 'RESOLVED'
  | 'DISMISSED'
  | 'ESCALATED';

export type AppealStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'DENIED';

export type CommunityRole = 'MEMBER' | 'MODERATOR' | 'LEAD';

export interface NotificationPreferences {
  in_app: {
    comments: boolean;
    upvotes: boolean;
    endorsements: boolean;
    follows: boolean;
    system: boolean;
  };
  email: {
    weekly_digest: boolean;
    major_announcements: boolean;
  };
}

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  headline?: string | null;
  bio?: string | null;
  role: UserRole;
  verification_status: VerificationStatus;
  skills: string[];
  github_url?: string | null;
  linkedin_url?: string | null;
  website_url?: string | null;
  is_banned: boolean;
  preferred_language?: SupportedLanguage;
  notification_preferences: NotificationPreferences;
  created_at: string;
  updated_at: string;
  follower_count?: number;
  following_count?: number;
  posts_count?: number;
}

export interface FounderMilestone {
  id: string;
  title: string;
  date: string;
  description: string;
  category: 'RESEARCH' | 'ARCHITECTURE' | 'COMPLIANCE' | 'EXHIBITION' | 'COMMUNITY';
  evidence_url?: string;
  badge?: string;
}

export interface FounderPublication {
  id: string;
  title: string;
  year: number;
  venue: string;
  url?: string;
  doi?: string;
}

export interface FounderProfile extends Profile {
  is_founder?: boolean;
  founder_badge?: string;
  vision_statement?: string;
  philosophical_quote?: string;
  milestones?: FounderMilestone[];
  publications?: FounderPublication[];
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  created_at: string;
}

export interface Post {
  id: string;
  author_id: string;
  community_id?: string | null;
  channel_id?: string | null;
  title: string;
  slug: string;
  summary?: string | null;
  content: string;
  type: PostType;
  status: PostStatus;
  cover_image_url?: string | null;
  view_count: number;
  upvote_count: number;
  comment_count: number;
  is_pinned: boolean;
  published_at?: string | null;
  created_at: string;
  updated_at: string;
  author?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url?: string | null;
    role: UserRole;
    verification_status: VerificationStatus;
    headline?: string | null;
  };
  tags?: string[];
  user_interactions?: {
    has_upvoted: boolean;
    has_endorsed: boolean;
    has_bookmarked: boolean;
  };
}

export interface Comment {
  id: string;
  post_id: string;
  author_id: string;
  parent_comment_id?: string | null;
  content: string;
  is_pinned: boolean;
  is_solution: boolean;
  created_at: string;
  updated_at: string;
  author?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url?: string | null;
    role: UserRole;
    verification_status: VerificationStatus;
  };
  replies?: Comment[];
}

export interface Interaction {
  id: string;
  user_id: string;
  post_id: string;
  type: InteractionType;
  created_at: string;
}

export interface Bookmark {
  id: string;
  user_id: string;
  post_id: string;
  collection_name: string;
  notes?: string | null;
  created_at: string;
  post?: Post;
}

export interface Follow {
  id: string;
  follower_id: string;
  following_id: string;
  created_at: string;
}

export interface Notification {
  id: string;
  recipient_id: string;
  actor_id?: string | null;
  type: NotificationType;
  title: string;
  body: string;
  template_key?: string | null;
  template_params?: Record<string, unknown> | null;
  resource_path?: string | null;
  is_read: boolean;
  created_at: string;
  actor?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url?: string | null;
  };
}

export interface Report {
  id: string;
  reporter_id: string;
  target_type: ReportTarget;
  target_id: string;
  category?: ReportCategory;
  reason: string;
  status: ReportStatus;
  workflow_state?: ReportStatus;
  severity?: SafetyReportSeverity;
  is_child_safety_alert?: boolean;
  assigned_specialist_id?: string | null;
  resolved_by?: string | null;
  resolution_notes?: string | null;
  appeal_status?: AppealStatus;
  appeal_reason?: string | null;
  appealed_at?: string | null;
  appeal_reviewed_by?: string | null;
  appeal_decision_notes?: string | null;
  created_at: string;
  resolved_at?: string | null;
}

export interface Community {
  id: string;
  creator_id: string;
  name: string;
  slug: string;
  description?: string | null;
  avatar_url?: string | null;
  banner_url?: string | null;
  is_private: boolean;
  member_count: number;
  created_at: string;
  updated_at: string;
  creator?: Profile;
}

export interface CommunityMember {
  id: string;
  community_id: string;
  user_id: string;
  role: CommunityRole;
  joined_at: string;
  profile?: Profile;
  community?: Community;
}

export interface CreatorChannel {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  description?: string | null;
  avatar_url?: string | null;
  banner_url?: string | null;
  is_verified: boolean;
  subscriber_count: number;
  created_at: string;
  updated_at: string;
  owner?: Profile;
}

export interface ChannelSubscriber {
  id: string;
  channel_id: string;
  user_id: string;
  subscribed_at: string;
  profile?: Profile;
  channel?: CreatorChannel;
}

export type CommunityChannelType = 'ANNOUNCEMENTS' | 'DISCUSSIONS' | 'QA_MENTORSHIP' | 'STUDY_ROOMS';

export interface CommunityChannel {
  id: string;
  community_id: string;
  name: string;
  slug: string;
  type: CommunityChannelType;
  description?: string | null;
  is_pinned?: boolean;
  topic_count?: number;
  created_at: string;
  updated_at: string;
}

export interface StudyRoom {
  id: string;
  community_id: string;
  title: string;
  description: string;
  topic: string;
  active_participants: number;
  max_participants: number;
  is_voice_active: boolean;
  is_whiteboard_active: boolean;
  scheduled_at?: string | null;
  created_at: string;
}
