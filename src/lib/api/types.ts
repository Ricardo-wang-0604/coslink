// src/lib/api/types.ts
// CosLink 完整类型定义（两套实现：mock / supabase 都必须满足）

// ===== 通用 =====

export type ApiResult<T> =
  | { data: T; error: null }
  | { data: null; error: string };

export type UUID = string;
export type ISODate = string; // YYYY-MM-DD
export type ISOTimestamp = string; // ISO 8601 with Z

// ===== 枚举（与 schema.sql 一致）=====

export type TeamRoleState =
  | 'closed'
  | 'recruiting'
  | 'reviewing'
  | 'confirmed'
  | 'left';

export type ApplicationStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'withdrawn';

export type ConvKind = 'team' | 'inquiry' | 'dm';

export type GreetStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'expired';

export type BookingStatus =
  | 'open'
  | 'draft'
  | 'confirmed'
  | 'done'
  | 'cancelled';

export const PROVIDER_KINDS = [
  'photo',
  'makeup',
  'prop',
  'retouch',
  'costume',
] as const;
export type ProviderKind = (typeof PROVIDER_KINDS)[number];

// ===== 表结构 =====

export type GuardianState = 'none' | 'declared';

export interface Profile {
  id: UUID;
  handle: string; // 可分享短 ID，格式 CL-XXXXX
  nickname: string;
  avatar_url: string | null;
  city: string | null;
  bio: string | null;
  birth_year: number | null;
  is_minor: boolean;
  can_do: string[]; // "我能做什么"多选值，cos/photo/makeup/prop/retouch/visit
  interest_ips: string[]; // 兴趣 IP tag 名，最多 6 个
  privacy_hidden: boolean; // 隐身：打开后自己的 pin 不公开
  accept_contact: boolean;
  show_attendance: boolean;
  accept_booking: boolean;
  guardian_state: GuardianState;
  guardian_relation: 'parent' | 'other' | null;
  guardian_declared_at: ISOTimestamp | null;
  created_at: ISOTimestamp;
}

export type GeoPrecision = 'street' | 'district' | 'city';

export interface GeoPin {
  user_id: UUID;
  lat: number;
  lng: number;
  precision: GeoPrecision;
  updated_at: ISOTimestamp;
}

export interface UpsertPinInput {
  lat: number;
  lng: number;
  precision: GeoPrecision;
}

export type EventKind = 'convention' | 'cafe' | 'citywalk' | 'tea_party' | 'other';
export type ContentStatus = 'published' | 'pending'; // pending = 用户提交待审核

export interface Event {
  id: UUID;
  name: string;
  kind: EventKind;
  custom_kind: string | null; // kind='other' 时有效
  city: string;
  venue: string | null;
  start_date: ISODate;
  end_date: ISODate | null;
  poster_url: string | null;
  official_url: string | null;
  ticket_url: string | null;
  source: string | null;
  verified_at: ISOTimestamp | null;
  status: ContentStatus;
  description: string | null;
  created_at: ISOTimestamp;
  demo?: boolean;

  // 16.4 作品集（可选，单独 portfolio 接口也能拿）
  // 这里留空，单独 api.getPortfolio(userId) 返回 { profiles, works }
}

export interface ProfileWork {
  id: UUID;
  user_id: UUID;
  image_url: string; // base64
  caption: string | null;
  ip_name: string | null;
  character_name: string | null;
  created_at: ISOTimestamp;
}

export interface Team {
  id: UUID;
  name: string;
  ip: string;
  event_id: UUID | null;
  city: string | null;
  capacity: number;
  cooperation: 'shoot' | 'visit';
  fee_mode: 'aa' | 'negotiate';
  intro: string | null;
  leader_id: UUID;
  status: 'open' | 'full' | 'closed';
  created_at: ISOTimestamp;
  /** 列表接口补充：已确认的槽位数（仅 listTeams / listTeamsByEvent 返回） */
  confirmed_count?: number;
  /** 列表接口补充：总槽位数（仅 listTeams / listTeamsByEvent 返回） */
  role_count?: number;
}

export interface TeamRole {
  id: UUID;
  team_id: UUID;
  name: string;
  kind: 'role' | 'crew';
  state: TeamRoleState;
  assignee_id: UUID | null;
  sort: number;
  note: string | null;
}

export interface Application {
  id: UUID;
  team_id: UUID;
  role_id: UUID;
  user_id: UUID;
  message: string | null;
  status: ApplicationStatus;
  created_at: ISOTimestamp;
}

export interface TeamTask {
  id: UUID;
  team_id: UUID;
  title: string;
  done: boolean;
  assignee_id: UUID | null;
  sort: number;
}

export interface Conversation {
  id: UUID;
  kind: ConvKind;
  ref_type: string | null; // 'team' | 'booking' | 'event' | 'portfolio'
  ref_id: UUID | null;
  last_msg_at: ISOTimestamp;
  created_at: ISOTimestamp;
}

export interface ConversationMember {
  conv_id: UUID;
  user_id: UUID;
  last_read_at: ISOTimestamp;
}

export interface Message {
  id: UUID;
  conv_id: UUID;
  sender_id: UUID;
  body: string | null;
  attachment_url: string | null;
  created_at: ISOTimestamp;
}

export interface Greeting {
  id: UUID;
  from_id: UUID;
  to_id: UUID;
  reason_type: string;
  reason_id: UUID | null;
  text: string;
  status: GreetStatus;
  conversation_id: UUID | null;
  created_at: ISOTimestamp;
}

export interface ProviderProfile {
  user_id: UUID;
  kinds: ProviderKind[];
  base_city: string | null;
  price_min: number | null;
  price_max: number | null;
  intro: string | null;
}

export interface Booking {
  id: UUID;
  kind: ProviderKind;
  event_id: UUID | null;
  team_id: UUID | null;
  client_id: UUID;
  provider_id: UUID | null;
  city: string;
  date: ISODate;
  duration_h: number | null;
  budget_min: number | null;
  budget_max: number | null;
  style: string | null;
  status: BookingStatus;
  settle: 'none' | 'paid' | 'received';
  cancel_rule: string | null;
  companion_relation: 'parent' | 'other' | null; // 未成年已声明时必填
  venue_type: 'public' | 'studio' | null; // 未成年已声明时必填
  minor_declared: boolean; // 渲染用：是否未成年 + 已声明
  created_at: ISOTimestamp;
}

// ===== 复合视图 =====

export interface TeamWithRoles extends Team {
  roles: TeamRole[];
  leader: Profile;
  confirmed_count: number;
}

export interface ApplicationWithUser extends Application {
  user: Profile;
}

export interface ConvWithLast extends Conversation {
  members: Profile[];
  last_message?: Message;
  unread: number;
}

// ===== API 接口（两套实现必须满足）=====

export interface Api {
  // --- 会话管理（mock 版用 localStorage + "当前账号"）---
  getCurrentUserId(): UUID; // 未登录会抛错，组件层应先用 isLoggedIn 判断或走路由守卫
  getCurrentUserIdOrNull(): UUID | null; // 未登录返回 null，不做任何兜底
  isLoggedIn(): boolean;
  loginDemoAccount(): Profile; // welcome 页「先用演示账号看看」
  logout(): void;
  setCurrentUserId(id: UUID): void;
  listDemoAccounts(): Profile[];

  // --- 事件 ---
  listEvents(): Promise<ApiResult<Event[]>>;
  hasAttendedEvent(eventId: UUID, userId: UUID): Promise<ApiResult<boolean>>;
  setAttendance(eventId: UUID, attending: boolean): Promise<ApiResult<void>>;
  countAttendance(eventId: UUID): Promise<ApiResult<number>>;
  submitEvent(input: EventSubmitInput): Promise<ApiResult<Event>>;
  reviewEvent(eventId: UUID, decision: 'published' | 'rejected'): Promise<ApiResult<Event>>;

  // --- 标签 ---
  listTags(): Promise<ApiResult<Tag[]>>;
  listHotTags(): Promise<ApiResult<Tag[]>>;
  addTagging(tagName: string, targetType: 'team' | 'event' | 'booking', targetId: UUID): Promise<ApiResult<Tag>>;
  removeTagging(tagId: UUID, targetType: 'team' | 'event' | 'booking', targetId: UUID): Promise<ApiResult<void>>;
  getTaggings(targetType: 'team' | 'event' | 'booking', targetId: UUID): Promise<ApiResult<Tag[]>>;

  // --- 搜索 ---
  search(q: string): Promise<ApiResult<SearchGroups>>;

  // --- 注册 / 账号 ---
  register(input: RegistrationInput): Promise<ApiResult<Profile>>;
  checkNickname(nickname: string): Promise<ApiResult<{ available: boolean }>>;

  // --- 作品集 ---
  listWorks(userId: UUID): Promise<ApiResult<ProfileWork[]>>;
  addWork(input: PortfolioEntry): Promise<ApiResult<ProfileWork>>;
  removeWork(workId: UUID): Promise<ApiResult<void>>;

  // --- 地图 pin ---
  listPins(): Promise<ApiResult<(GeoPin & { nickname: string; avatar_url: string | null; city: string; is_minor: boolean })[]>>;
  upsertMyPin(input: UpsertPinInput): Promise<ApiResult<GeoPin>>;
  removeMyPin(): Promise<ApiResult<void>>;

  // --- 团队 ---
  listTeams(): Promise<ApiResult<Team[]>>;
  listTeamsByEvent(eventId: UUID): Promise<ApiResult<Team[]>>;
  getTeam(id: UUID): Promise<ApiResult<TeamWithRoles>>;
  createTeam(input: CreateTeamInput): Promise<ApiResult<Team>>;
  updateTeam(id: UUID, patch: Partial<Team>): Promise<ApiResult<Team>>;
  deleteTeam(id: UUID): Promise<ApiResult<void>>;

  // --- 槽位 ---
  createRole(teamId: UUID, input: CreateRoleInput): Promise<ApiResult<TeamRole>>;
  updateRole(id: UUID, patch: Partial<TeamRole>): Promise<ApiResult<TeamRole>>;
  deleteRole(id: UUID): Promise<ApiResult<void>>;

  // --- 申请 ---
  listApplications(roleId: UUID): Promise<ApiResult<ApplicationWithUser[]>>;
  listApplicationsByTeam(teamId: UUID): Promise<ApiResult<Application[]>>;
  listMyApplications(): Promise<ApiResult<Application[]>>;
  submitApplication(input: SubmitAppInput): Promise<ApiResult<Application>>;
  withdrawApplication(id: UUID): Promise<ApiResult<void>>;
  reviewApplication(
    appId: UUID,
    decision: 'accept' | 'reject',
  ): Promise<ApiResult<void>>;

  // --- 团队筹备清单 ---
  listTasks(teamId: UUID): Promise<ApiResult<TeamTask[]>>;
  toggleTaskDone(id: UUID, done: boolean): Promise<ApiResult<TeamTask>>;

  // --- 会话 ---
  listConversations(): Promise<ApiResult<ConvWithLast[]>>;
  getMessages(convId: UUID): Promise<ApiResult<Message[]>>;
  sendMessage(convId: UUID, body: string | null, attachmentUrl?: string | null): Promise<ApiResult<Message>>;

  // --- 打招呼（陌生人私信前置）---
  listIncomingGreetings(): Promise<ApiResult<Greeting[]>>;
  listOutgoingGreetings(): Promise<ApiResult<Greeting[]>>;
  sendGreeting(input: SendGreetInput): Promise<ApiResult<Greeting>>;
  acceptGreeting(id: UUID): Promise<ApiResult<Conversation>>;
  declineGreeting(id: UUID): Promise<ApiResult<void>>;

  // --- 约拍 ---
  listBookings(): Promise<ApiResult<Booking[]>>;
  listOpenBookings(): Promise<ApiResult<Booking[]>>;
  listMyBookings(): Promise<ApiResult<Booking[]>>;
  createBooking(input: CreateBookingInput): Promise<ApiResult<Booking>>;
  acceptBooking(bookingId: UUID): Promise<ApiResult<Booking>>;
  markPaid(bookingId: UUID, who: 'client' | 'provider'): Promise<ApiResult<Booking>>;

  // --- 服务方 ---
  getProvider(userId: UUID): Promise<ApiResult<ProviderProfile & Profile>>;

  // --- 用户 ---
  getProfile(id: UUID): Promise<ApiResult<Profile>>;
  updateProfile(patch: Partial<Profile>): Promise<ApiResult<Profile>>;
}

// ===== 输入类型 =====

export interface CreateTeamInput {
  name: string;
  ip: string;
  event_id?: UUID | null;
  city?: string | null;
  capacity?: number;
  cooperation?: 'shoot' | 'visit';
  fee_mode?: 'aa' | 'negotiate';
  intro?: string | null;
}

export interface CreateRoleInput {
  name: string;
  kind?: 'role' | 'crew';
  state?: TeamRoleState;
  note?: string | null;
  sort?: number;
}

export interface SubmitAppInput {
  team_id: UUID;
  role_id: UUID;
  message?: string | null;
}

export interface SendGreetInput {
  to: UUID;
  reason_type: string;
  reason_id?: UUID | null;
  text: string;
}

export interface CreateBookingInput {
  kind: ProviderKind;
  city: string;
  date: ISODate;
  event_id?: UUID | null;
  team_id?: UUID | null;
  duration_h?: number | null;
  budget_min?: number | null;
  budget_max?: number | null;
  style?: string | null;
  companion_relation?: 'parent' | 'other' | null;
  venue_type?: 'public' | 'studio' | null;
}

// ===== 新：标签 / 搜索 / 活动提交 =====

export interface Tag {
  id: UUID;
  name: string;
  kind: 'ip' | 'theme' | 'custom';
  created_by: UUID | null; // 预置标签为 null
  created_at: ISOTimestamp;
  report_count: number;
}

export interface Tagging {
  tag_id: UUID;
  target_type: 'team' | 'event' | 'booking';
  target_id: UUID;
}

export interface EventSubmitInput {
  name: string;
  kind: EventKind;
  custom_kind?: string | null;
  city: string;
  venue?: string | null;
  start_date: ISODate;
  end_date?: ISODate | null;
  official_url?: string | null;
  description?: string | null;
  tag_names?: string[];
}

export interface SearchGroups {
  events: { item: Event; score: number }[];
  teams: { item: Team; score: number }[];
  bookings: { item: Booking; score: number }[];
  users: UserSearchResult[];
}

export interface RegistrationInput {
  nickname: string;
  city: string;
  birth_year: number;
  can_do?: string[];
  avatar_url?: string | null;
  bio?: string | null;
}

export interface UserSearchResult {
  id: UUID;
  handle: string;
  nickname: string;
  avatar_url: string | null;
  city: string | null;
  bio: string | null;
  can_do: string[];
  is_minor: boolean;
}

export interface PortfolioEntry {
  image_url: string; // base64
  caption?: string | null;
  ip_name?: string | null;
  character_name?: string | null;
}
