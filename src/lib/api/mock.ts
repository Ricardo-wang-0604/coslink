// src/lib/api/mock.ts
// localStorage 实现，键名 coslink.mock.v1
// 所有业务规则一条都不能省

import type {
  Api,
  ApiResult,
  Application,
  ApplicationWithUser,
  Booking,
  Conversation,
  ConversationMember,
  ConvWithLast,
  Event,
  EventSubmitInput,
  GeoPin,
  Greeting,
  ISOTimestamp,
  Message,
  PortfolioEntry,
  Profile,
  ProfileWork,
  ProviderProfile,
  RegistrationInput,
  SearchGroups,
  Tag,
  Tagging,
  Team,
  TeamRole,
  TeamTask,
  TeamWithRoles,
  UserSearchResult,
  UUID,
} from './types';
import { PROVIDER_KINDS } from './types';

// ============================================================
// 常量
// ============================================================

const STORAGE_KEY = 'coslink.mock.v1';
const CURRENT_USER_KEY = 'coslink.mock.current_user';

interface Store {
  profiles: Profile[];
  events: Event[];
  attendance: Array<{ event_id: UUID; user_id: UUID; intent: string }>;
  teams: Team[];
  roles: TeamRole[];
  applications: Application[];
  tasks: TeamTask[];
  conversations: Conversation[];
  conv_members: ConversationMember[];
  messages: Message[];
  greetings: Greeting[];
  provider_profiles: ProviderProfile[];
  bookings: Booking[];
  tags: Tag[];
  taggings: Tagging[];
  works: ProfileWork[];
  geo_pins: GeoPin[];
}

// ============================================================
// 辅助函数
// ============================================================

function uuid(): UUID {
  // 简单 uuid，够 mock 用
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function nowTs(): ISOTimestamp {
  return new Date().toISOString();
}

function readStore(): Store {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const seeded = seedStore();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
    return seeded;
  }
  try {
    const parsed = JSON.parse(raw) as Store;
    const migrated = migrateStore(parsed);
    if (migrated) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    const seeded = seedStore();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
    return seeded;
  }
}

// 老版本 localStorage 数据补字段。返回 true 表示发生过迁移、需要回写
function migrateStore(s: Store): boolean {
  let changed = false;
  const usedHandles = new Set<string>();
  for (const p of s.profiles) {
    if (!p.handle) {
      p.handle = generateHandle(usedHandles);
      usedHandles.add(p.handle);
      changed = true;
    } else {
      usedHandles.add(p.handle);
    }
    if (p.can_do === undefined) { p.can_do = []; changed = true; }
    if (p.interest_ips === undefined) { p.interest_ips = []; changed = true; }
    if (p.privacy_hidden === undefined) { p.privacy_hidden = false; changed = true; }
  }
  if (!Array.isArray(s.works)) { s.works = []; changed = true; }
  if (!Array.isArray(s.geo_pins)) { s.geo_pins = []; changed = true; }
  return changed;
}

function writeStore(s: Store): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

function result<T>(data: T): ApiResult<T> {
  return { data, error: null };
}

function err<T>(msg: string): ApiResult<T> {
  return { data: null, error: msg };
}

// ============================================================
// 演示账号（固定 id，方便切换）
// ============================================================

// 生成 200×200 SVG 头像 data URL：纯色背景 + 居中昵称首字，白色字
function makeDemoAvatar(nickname: string, color: string): string {
  const ch = nickname.replace(/^Coser\s*/i, '')[0] ?? '?';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="${color}"/><text x="100" y="132" text-anchor="middle" font-family="sans-serif" font-size="100" font-weight="bold" fill="white" opacity="0.92">${ch}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

// 生成可分享短 ID：CL- + 5 位大写字母数字（去除易混的 0/O、1/I）
const HANDLE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateHandle(existing: Set<string>): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let suffix = '';
    for (let i = 0; i < 5; i++) {
      suffix += HANDLE_CHARS[Math.floor(Math.random() * HANDLE_CHARS.length)];
    }
    const handle = `CL-${suffix}`;
    if (!existing.has(handle)) return handle;
  }
  // 极端兜底：时间戳后缀
  return `CL-${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

const DEMO_AVATAR_COLORS = [
  '#3B82F6', // blue  → 团长阿橙
  '#0EA5E9', // sky   → 摄影师白夜
  '#F97316', // orange→ 妆造小棠
  '#8B5CF6', // violet→ Coser 璃月
  '#14B8A6', // teal  → 道具老师老陈
  '#EF4444', // red   → 初中生小明
] as const;

export const DEMO_USERS: {
  id: UUID;
  nickname: string;
  city: string;
  is_minor: boolean;
  accept_booking: boolean;
  guardian_state?: import('./types').GuardianState;
  guardian_relation?: 'parent' | 'other' | null;
  guardian_declared_at?: string | null;
}[] = [
  { id: 'u-demo-01', nickname: '团长阿橙', city: '上海', is_minor: false, accept_booking: true, guardian_state: 'none', guardian_relation: null, guardian_declared_at: null },
  { id: 'u-demo-02', nickname: '摄影师白夜', city: '上海', is_minor: false, accept_booking: true, guardian_state: 'none', guardian_relation: null, guardian_declared_at: null },
  { id: 'u-demo-03', nickname: '妆造小棠', city: '杭州', is_minor: false, accept_booking: true, guardian_state: 'none', guardian_relation: null, guardian_declared_at: null },
  { id: 'u-demo-04', nickname: 'Coser 璃月', city: '上海', is_minor: false, accept_booking: false, guardian_state: 'none', guardian_relation: null, guardian_declared_at: null },
  { id: 'u-demo-05', nickname: '道具老师老陈', city: '北京', is_minor: false, accept_booking: true, guardian_state: 'none', guardian_relation: null, guardian_declared_at: null },
  { id: 'u-demo-06', nickname: '初中生小明', city: '成都', is_minor: true, accept_booking: false, guardian_state: 'none', guardian_relation: null, guardian_declared_at: null },
];

// ============================================================
// 演示数据种子
// ============================================================

function seedStore(): Store {
  // 演示账号固定短 ID（重置数据后保持不变，方便演示）
  const DEMO_HANDLES = ['CL-ACH01', 'CL-BYE02', 'CL-TAN03', 'CL-LIY04', 'CL-CHN05', 'CL-XM06'];

  const profiles: Profile[] = DEMO_USERS.map((u, idx) => ({
    id: u.id,
    handle: DEMO_HANDLES[idx],
    nickname: u.nickname,
    avatar_url: makeDemoAvatar(u.nickname, DEMO_AVATAR_COLORS[idx % DEMO_AVATAR_COLORS.length]),
    city: u.city,
    bio: null,
    birth_year: u.is_minor ? 2012 : 1998,
    is_minor: u.is_minor,
    can_do: [] as string[],
    interest_ips: [] as string[],
    privacy_hidden: false,
    accept_contact: true,
    show_attendance: true,
    accept_booking: u.accept_booking,
    guardian_state: 'none',
    guardian_relation: null,
    guardian_declared_at: null,
    created_at: '2025-01-01T00:00:00Z',
  }));

  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const offset = (days: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + days);
    return iso(d);
  };

  const events: Event[] = [
    {
      id: 'e-demo-01',
      name: '上海 CP30 · 演示数据',
      kind: 'convention',
      custom_kind: null,
      city: '上海',
      venue: '世博中心',
      start_date: offset(14),
      end_date: offset(15),
      poster_url: null,
      official_url: null,
      ticket_url: null,
      source: '演示数据 · 无官方来源',
      verified_at: null,
      status: 'published',
      description: null,
      created_at: '2025-01-01T00:00:00Z',
      demo: true,
    },
    {
      id: 'e-demo-02',
      name: '杭州 AniExpo 2026 · 演示数据',
      kind: 'convention',
      custom_kind: null,
      city: '杭州',
      venue: '杭州国际博览中心',
      start_date: offset(30),
      end_date: offset(31),
      poster_url: null,
      official_url: null,
      ticket_url: null,
      source: '演示数据 · 无官方来源',
      verified_at: null,
      status: 'published',
      description: null,
      created_at: '2025-01-01T00:00:00Z',
      demo: true,
    },
    {
      id: 'e-demo-03',
      name: '成都 ComiDay 29 · 演示数据',
      kind: 'convention',
      custom_kind: null,
      city: '成都',
      venue: '成都世纪城新国际会展中心',
      start_date: offset(45),
      end_date: offset(46),
      poster_url: null,
      official_url: null,
      ticket_url: null,
      source: '演示数据 · 无官方来源',
      verified_at: null,
      status: 'published',
      description: null,
      created_at: '2025-01-01T00:00:00Z',
      demo: true,
    },
    {
      id: 'e-demo-04',
      name: '原神 × 主题联动餐厅（上海） · 演示数据',
      kind: 'cafe',
      custom_kind: null,
      city: '上海',
      venue: '静安寺 某某主题餐厅',
      start_date: offset(7),
      end_date: offset(30),
      poster_url: null,
      official_url: null,
      ticket_url: null,
      source: '演示数据 · 无官方来源',
      verified_at: null,
      status: 'published',
      description: '原神主题套餐 + 限定周边快闪店',
      created_at: '2025-01-01T00:00:00Z',
      demo: true,
    },
    {
      id: 'e-demo-05',
      name: '杭州西湖 City Walk（原神璃月主题）· 演示数据',
      kind: 'citywalk',
      custom_kind: null,
      city: '杭州',
      venue: '断桥集合点',
      start_date: offset(5),
      end_date: offset(5),
      poster_url: null,
      official_url: null,
      ticket_url: null,
      source: '演示数据 · 无官方来源',
      verified_at: null,
      status: 'published',
      description: '周六下午 14:00，断桥集合，沿西湖走一圈打卡璃月风格拍照点',
      created_at: '2025-01-01T00:00:00Z',
      demo: true,
    },
  ];

  // 8 个团队，每队 4-6 槽位
  const teamDefs = [
    { ip: '明日方舟', name: '方舟·主线特别行动', leader: 'u-demo-01', event: 'e-demo-01', roles: ['阿米娅', '凯尔希', '陈', '星熊', '摄影师'] },
    { ip: '原神', name: '原神·璃月篇团片', leader: 'u-demo-04', event: 'e-demo-01', roles: ['胡桃', '钟离', '魈', '甘雨', '妆造'] },
    { ip: '崩坏：星穹铁道', name: '星穹铁道·空间站篇', leader: 'u-demo-01', event: 'e-demo-02', roles: ['卡芙卡', '银枝', '三月七', '希儿'] },
    { ip: '葬送的芙莉莲', name: '芙莉莲·最终章团', leader: 'u-demo-04', event: 'e-demo-02', roles: ['芙莉莲', '菲伦', '休塔尔克', '辛美尔'] },
    { ip: '新世纪福音战士', name: 'EVA·初号机出击', leader: 'u-demo-01', event: 'e-demo-03', roles: ['绫波丽', '明日香', '碇真嗣', '定元堂'] },
    { ip: '鬼灭之刃', name: '鬼灭·无限列车篇', leader: 'u-demo-04', event: 'e-demo-03', roles: ['炼狱杏寿郎', '炭治郎', '祢豆子', '伊之助', '善逸'] },
    { ip: '全职猎人', name: '猎人·蚁王篇', leader: 'u-demo-01', event: 'e-demo-01', roles: ['小杰', '奇犽', '酷拉皮卡', '雷欧力'] },
    { ip: '咒术回战', name: '咒术·涉谷事变', leader: 'u-demo-04', event: 'e-demo-02', roles: ['虎杖', '伏黑惠', '钉崎野蔷薇', '五条悟', '摄影师'] },
  ];

  const applicants: UUID[] = ['u-demo-02', 'u-demo-03', 'u-demo-05'];

  const teams: Team[] = [];
  const roles: TeamRole[] = [];
  const applications: Application[] = [];

  teamDefs.forEach((def, ti) => {
    const teamId = `t-demo-${ti + 1}`;
    teams.push({
      id: teamId,
      name: def.name,
      ip: def.ip,
      event_id: def.event as UUID,
      city: null,
      capacity: def.roles.length,
      cooperation: 'shoot',
      fee_mode: 'aa',
      intro: `《${def.ip}》主题团片招募中。团长：${profiles.find((p) => p.id === def.leader)?.nickname}`,
      leader_id: def.leader as UUID,
      status: 'open',
      created_at: '2025-01-01T00:00:00Z',
    });
    def.roles.forEach((rname, ri) => {
      const roleId = `r-${teamId}-${ri + 1}`;
      const isCrew = rname === '摄影师' || rname === '妆造';
      // 前两个团队的前两个槽位设为已确认，其他为招募中
      let state: TeamRole['state'] = 'recruiting';
      let assignee: UUID | null = null;
      if (ti === 0 && ri === 0) {
        state = 'confirmed';
        assignee = 'u-demo-04';
      } else if (ti === 0 && ri === 1) {
        state = 'confirmed';
        assignee = 'u-demo-03';
      } else if (ti === 1 && ri === 0) {
        state = 'confirmed';
        assignee = 'u-demo-04';
      }
      roles.push({
        id: roleId,
        team_id: teamId,
        name: rname,
        kind: isCrew ? 'crew' : 'role',
        state,
        assignee_id: assignee,
        sort: ri,
        note: null,
      });
      // 给若干招募中槽位塞申请，模拟真实场景
      if (state === 'recruiting' && (ti + ri) % 3 === 0) {
        applicants.forEach((uid, ai) => {
          applications.push({
            id: uuid(),
            team_id: teamId,
            role_id: roleId,
            user_id: uid,
            message: '很喜欢这个角色，出过类似的可以看作品集！',
            status: ai === 0 ? 'pending' : 'pending',
            created_at: '2025-01-02T00:00:00Z',
          });
        });
      }
    });
  });

  // 给前两个团队各补 closed + reviewing 槽位，让五种状态（confirmed/recruiting/reviewing/closed）都能看到
  const extras: { teamIdx: number; closed: string; reviewing: string; reviewer: UUID }[] = [
    { teamIdx: 0, closed: '塞雷娅', reviewing: '能天使（二队）', reviewer: applicants[2] },
    { teamIdx: 1, closed: '温迪', reviewing: '砂糖', reviewer: applicants[1] },
  ];
  extras.forEach((ex) => {
    const teamId = `t-demo-${ex.teamIdx + 1}`;
    const teamRoles = roles.filter((r) => r.team_id === teamId);
    const maxSort = teamRoles.reduce((m, r) => Math.max(m, r.sort), -1);

    roles.push({
      id: `r-${teamId}-extra-closed`,
      team_id: teamId,
      name: ex.closed,
      kind: 'role',
      state: 'closed',
      assignee_id: null,
      sort: maxSort + 1,
      note: null,
    });

    const reviewingRoleId = `r-${teamId}-extra-reviewing`;
    roles.push({
      id: reviewingRoleId,
      team_id: teamId,
      name: ex.reviewing,
      kind: 'role',
      state: 'reviewing',
      assignee_id: null,
      sort: maxSort + 2,
      note: null,
    });
    applications.push({
      id: uuid(),
      team_id: teamId,
      role_id: reviewingRoleId,
      user_id: ex.reviewer,
      message: '很想试这个角色！有出过类似的，可以看作品集',
      status: 'pending',
      created_at: '2025-01-03T00:00:00Z',
    });

    // 再补一个 state='left' 槽位（让五种状态齐全）
    roles.push({
      id: `r-${teamId}-extra-left`,
      team_id: teamId,
      name: '临时退出位',
      kind: 'role',
      state: 'left',
      assignee_id: null,
      sort: maxSort + 3,
      note: '成员临时有事退团，等招募新补位',
    });
  });

  const provider_profiles: ProviderProfile[] = [
    { user_id: 'u-demo-02', kinds: ['photo'], base_city: '上海', price_min: 500, price_max: 1500, intro: '擅长棚拍和外景，设备全画幅+85/1.4' },
    { user_id: 'u-demo-03', kinds: ['makeup'], base_city: '杭州', price_min: 300, price_max: 800, intro: '日系、古风、暗黑都能hold住，含妆发' },
    { user_id: 'u-demo-05', kinds: ['prop', 'costume'], base_city: '北京', price_min: 200, price_max: 1000, intro: '手作道具，衣服自己打版' },
  ];

  // 给每个团队 leader 建一个 team 会话（包含 leader 自己 + 已确认成员）
  const conversations: Conversation[] = [];
  const conv_members: ConversationMember[] = [];

  teams.forEach((team) => {
    const confirmed = roles.filter((r) => r.team_id === team.id && r.state === 'confirmed');
    const members = new Set<UUID>([team.leader_id]);
    confirmed.forEach((r) => r.assignee_id && members.add(r.assignee_id));

    const cid = `c-team-${team.id}`;
    conversations.push({
      id: cid,
      kind: 'team',
      ref_type: 'team',
      ref_id: team.id,
      last_msg_at: '2025-01-01T00:00:00Z',
      created_at: '2025-01-01T00:00:00Z',
    });
    members.forEach((uid) => {
      conv_members.push({
        conv_id: cid,
        user_id: uid,
        last_read_at: '2025-01-01T00:00:00Z',
      });
    });
  });

  const messages: Message[] = [];
  const greetings: Greeting[] = [
    // 种子：给默认账号（团长阿橙）造 2 条待处理打招呼，让消息页顶部一打开就有"待处理的打招呼（2）"
    {
      id: uuid(),
      from_id: 'u-demo-02', // 摄影师白夜
      to_id: 'u-demo-01', // 团长阿橙（默认账号）
      reason_type: 'booking',
      reason_id: null,
      text: '您好，CP30 档期我还空着，想接几个团片的摄影，价格好商量。',
      status: 'pending',
      conversation_id: null,
      created_at: '2025-01-05T14:20:00Z',
    },
    {
      id: uuid(),
      from_id: 'u-demo-03', // 妆造小棠
      to_id: 'u-demo-01', // 团长阿橙
      reason_type: 'slot',
      reason_id: null,
      text: '我想进您方舟团，有出过凯尔希类似风格，可以看作品集。',
      status: 'pending',
      conversation_id: null,
      created_at: '2025-01-05T15:10:00Z',
    },
  ];
  const bookings: Booking[] = [
    {
      id: uuid(),
      kind: 'photo',
      event_id: 'e-demo-01',
      team_id: 't-demo-1',
      client_id: 'u-demo-01', // 阿橙（团长发的）
      provider_id: null,
      city: '上海',
      date: '2026-12-23',
      duration_h: 4,
      budget_min: 600,
      budget_max: 1200,
      style: '偏电影感正片，下午光线好',
      status: 'open',
      settle: 'none',
      cancel_rule: '活动前 48h 可免费取消',
      companion_relation: null,
      venue_type: null,
      minor_declared: false,
      created_at: '2026-12-09T10:00:00Z',
    },
    {
      id: uuid(),
      kind: 'makeup',
      event_id: 'e-demo-01',
      team_id: 't-demo-2',
      client_id: 'u-demo-04',
      provider_id: 'u-demo-03', // 妆造小棠
      city: '上海',
      date: '2026-12-23',
      duration_h: 3,
      budget_min: 400,
      budget_max: 800,
      style: '原神璃月角色妆，偏古典',
      status: 'confirmed',
      settle: 'paid',
      cancel_rule: null,
      companion_relation: null,
      venue_type: null,
      minor_declared: false,
      created_at: '2026-12-08T16:00:00Z',
    },
    // 其他用户发的 open 单（广场能看到，不在"我的"里）
    {
      id: uuid(),
      kind: 'makeup',
      event_id: 'e-demo-02',
      team_id: null,
      client_id: 'u-demo-02', // 摄影师白夜 发的妆造单（杭州漫展）
      provider_id: null,
      city: '杭州',
      date: '2026-01-05',
      duration_h: 2,
      budget_min: 300,
      budget_max: 600,
      style: '星穹铁道三月七，粉头发，要根妆+发片造型',
      status: 'open',
      settle: 'none',
      cancel_rule: '活动前 72h 可免费取消',
      companion_relation: null,
      venue_type: null,
      minor_declared: false,
      created_at: '2026-12-10T09:00:00Z',
    },
    {
      id: uuid(),
      kind: 'retouch',
      event_id: null,
      team_id: null,
      client_id: 'u-demo-03', // 妆造小棠 发的后期单
      provider_id: null,
      city: '成都',
      date: '2026-01-15',
      duration_h: null,
      budget_min: 500,
      budget_max: 1000,
      style: 'ComiDay 29 棚拍 10 张人像后期，精修皮肤 + 色调统一',
      status: 'open',
      settle: 'none',
      cancel_rule: null,
      companion_relation: null,
      venue_type: null,
      minor_declared: false,
      created_at: '2026-12-09T22:00:00Z',
    },
    {
      id: uuid(),
      kind: 'costume',
      event_id: null,
      team_id: null,
      client_id: 'u-demo-05', // 道具老师老陈 发的服装定制单
      provider_id: null,
      city: '上海',
      date: '2026-02-01',
      duration_h: null,
      budget_min: 800,
      budget_max: 2000,
      style: 'Frieren 芙莉莲常服，需要打版+定制，版型要还原动画',
      status: 'open',
      settle: 'none',
      cancel_rule: '下单后 3 天内可取消',
      companion_relation: null,
      venue_type: null,
      minor_declared: false,
      created_at: '2026-12-09T11:00:00Z',
    },
  ];

  // 地图 pin：6 个演示账号各一个位置，precision 大多 district，给一个 city 做对比
  const geo_pins: GeoPin[] = [
    { user_id: 'u-demo-01', lat: 31.23, lng: 121.47, precision: 'district', updated_at: '2025-01-01T00:00:00Z' },
    { user_id: 'u-demo-02', lat: 31.21, lng: 121.52, precision: 'district', updated_at: '2025-01-01T00:00:00Z' },
    { user_id: 'u-demo-03', lat: 30.27, lng: 120.15, precision: 'district', updated_at: '2025-01-01T00:00:00Z' },
    { user_id: 'u-demo-04', lat: 31.26, lng: 121.46, precision: 'street', updated_at: '2025-01-01T00:00:00Z' },
    { user_id: 'u-demo-05', lat: 39.90, lng: 116.40, precision: 'district', updated_at: '2025-01-01T00:00:00Z' },
    { user_id: 'u-demo-06', lat: 30.57, lng: 104.07, precision: 'city', updated_at: '2025-01-01T00:00:00Z' },
  ];

  // 预置 5 个 IP 标签 + 几个 taggings（让 Discover 里 team 能立即挂出标签）
  const TAGS_SEED = [
    { name: '明日方舟', kind: 'ip' as const },
    { name: '原神', kind: 'ip' as const },
    { name: '崩坏星穹铁道', kind: 'ip' as const },
    { name: '芙莉莲', kind: 'ip' as const },
    { name: '咒术回战', kind: 'ip' as const },
  ];
  const tags: Tag[] = TAGS_SEED.map((t) => ({
    id: uuid(),
    name: t.name,
    kind: t.kind,
    created_by: null,
    created_at: '2026-01-01T00:00:00Z',
    report_count: 0,
  }));
  // 预置 taggings：每个 team 挂对应 IP
  const taggings: Tagging[] = [
    { tag_id: tags.find((t) => t.name === '明日方舟')!.id, target_type: 'team', target_id: 't-demo-1' },
    { tag_id: tags.find((t) => t.name === '原神')!.id, target_type: 'team', target_id: 't-demo-2' },
    { tag_id: tags.find((t) => t.name === '崩坏星穹铁道')!.id, target_type: 'team', target_id: 't-demo-4' },
    { tag_id: tags.find((t) => t.name === '芙莉莲')!.id, target_type: 'team', target_id: 't-demo-6' },
    { tag_id: tags.find((t) => t.name === '咒术回战')!.id, target_type: 'team', target_id: 't-demo-8' },
  ];
  // 几个 event 也挂（搜索演示用）
  taggings.push({ tag_id: tags.find((t) => t.name === '原神')!.id, target_type: 'event', target_id: 'e-demo-04' });

  // 每个团队会话插 2-3 条种子消息（真实感，别空壳）
  const teamSeedChats = [
    {
      leader: '大家好！CP30 档期定了 12-23，第一天早上 8:30 在 2 号口集合。',
      reply: ['收到！期待～', '没问题 会准时到的！'],
    },
    {
      leader: '团片风格我想拍偏电影感的正片，大家服装道具最近能准备起来吗？',
      reply: ['我服装已经订好了！', '妆造我这边能搞定'],
    },
    {
      leader: '费用先按 AA 预收，拍摄和场地分摊，后面多退少补。',
      reply: ['好的', '没问题'],
    },
    {
      leader: 'EVA 定妆照下周六在 798 棚里拍，大家都确认下时间。',
      reply: ['OK', '好的 记一下'],
    },
  ];
  conversations.forEach((conv, ci) => {
    if (conv.kind !== 'team') return;
    const teamId = conv.ref_id;
    if (!teamId) return;
    const team = teams.find((t) => t.id === teamId);
    if (!team) return;

    const seed = teamSeedChats[ci % teamSeedChats.length];
    const leaderId = team.leader_id;
    // 2-3 条：leader 说 + 成员接
    const confirmedIds = roles
      .filter((r) => r.team_id === teamId && r.state === 'confirmed' && r.assignee_id)
      .map((r) => r.assignee_id!);
    const firstReply = confirmedIds[0] ?? applicants[0];
    const secondReply = confirmedIds[1] ?? applicants[1];

    const baseTime = new Date('2025-01-02T10:00:00Z').getTime();
    messages.push({
      id: uuid(),
      conv_id: conv.id,
      sender_id: leaderId,
      body: seed.leader,
      attachment_url: null,
      created_at: new Date(baseTime).toISOString(),
    });
    messages.push({
      id: uuid(),
      conv_id: conv.id,
      sender_id: firstReply,
      body: seed.reply[0],
      attachment_url: null,
      created_at: new Date(baseTime + 60_000).toISOString(),
    });
    if (secondReply) {
      messages.push({
        id: uuid(),
        conv_id: conv.id,
        sender_id: secondReply,
        body: seed.reply[1] ?? '收到～',
        attachment_url: null,
        created_at: new Date(baseTime + 180_000).toISOString(),
      });
    }
    conv.last_msg_at = new Date(baseTime + 180_000).toISOString();
  });

  // 默认筹备清单：每个团队都有一份，前两条设为已完成
  const defaultTaskTitles = [
    '确认漫展档期与集合时间',
    '锁定阵容',
    '定妆造 / 约妆娘',
    '选拍摄地点与备用点',
    '确认费用分摊方式',
    '整理服装道具清单',
    '预约摄影师档期',
  ];
  const tasks: TeamTask[] = teams.flatMap((t) =>
    defaultTaskTitles.map((title, i) => ({
      id: uuid(),
      team_id: t.id,
      title,
      done: i < 2,
      assignee_id: null,
      sort: i,
    })),
  );

  return {
    profiles,
    events,
    attendance: [],
    teams,
    roles,
    applications,
    tasks,
    conversations,
    conv_members,
    messages,
    greetings,
    provider_profiles,
    bookings,
    tags,
    taggings,
    works: [],
    geo_pins,
  };
}

// 读取当前登录用户 id；未登录返回 null，不做任何自动兜底
function getCurrentUserIdOrNull(): UUID | null {
  const cur = localStorage.getItem(CURRENT_USER_KEY);
  if (!cur) return null;
  // 必须在 profiles 里真实存在（演示账号 + 注册账号都算），否则视为未登录
  const s = readStore();
  const exists = s.profiles.some((p) => p.id === cur);
  if (!exists) {
    localStorage.removeItem(CURRENT_USER_KEY);
    return null;
  }
  return cur;
}

// 业务方法内部用：未登录直接抛错。路由守卫保证正常流程走不到这里
function ensureCurrentUser(): UUID {
  const cur = getCurrentUserIdOrNull();
  if (!cur) {
    throw new Error('未登录，请先完成注册或选择演示账号');
  }
  return cur;
}

// ============================================================
// 辅助子查询
// ============================================================

function profileMap(s: Store): Map<UUID, Profile> {
  const m = new Map<UUID, Profile>();
  s.profiles.forEach((p) => m.set(p.id, p));
  return m;
}

function leaderOf(s: Store, teamId: UUID): UUID | null {
  return s.teams.find((t) => t.id === teamId)?.leader_id ?? null;
}

function memberOfTeam(s: Store, teamId: UUID, userId: UUID): boolean {
  const roles = s.roles.filter((r) => r.team_id === teamId && r.state === 'confirmed');
  const isLeader = leaderOf(s, teamId) === userId;
  const isMember = roles.some((r) => r.assignee_id === userId);
  return isLeader || isMember;
}

// ============================================================
// 完整 Api 实现
// ============================================================

export const api: Api = {
  // --- 会话管理 ---

  getCurrentUserId(): UUID {
    return ensureCurrentUser();
  },

  getCurrentUserIdOrNull(): UUID | null {
    return getCurrentUserIdOrNull();
  },

  isLoggedIn(): boolean {
    return getCurrentUserIdOrNull() !== null;
  },

  loginDemoAccount(): Profile {
    const s = readStore();
    const demo = s.profiles.find((p) => p.id === DEMO_USERS[0].id);
    if (!demo) throw new Error('演示账号不存在');
    localStorage.setItem(CURRENT_USER_KEY, demo.id);
    return demo;
  },

  logout(): void {
    localStorage.removeItem(CURRENT_USER_KEY);
  },

  setCurrentUserId(id: UUID): void {
    localStorage.setItem(CURRENT_USER_KEY, id);
  },

  listDemoAccounts(): Profile[] {
    const s = readStore();
    const pm = profileMap(s);
    return DEMO_USERS.map((u) => pm.get(u.id)!).filter(Boolean);
  },

  // --- 事件 ---

  async listEvents(): Promise<ApiResult<Event[]>> {
    const s = readStore();
    const sorted = [...s.events]
      .filter((e) => e.status === 'published')
      .sort((a, b) =>
        a.start_date < b.start_date ? -1 : a.start_date > b.start_date ? 1 : 0,
      );
    return result(sorted);
  },

  async hasAttendedEvent(eventId, userId): Promise<ApiResult<boolean>> {
    const s = readStore();
    const hit = s.attendance.find(
      (a) => a.event_id === eventId && a.user_id === userId && a.intent === 'going',
    );
    return result(!!hit);
  },

  async setAttendance(eventId, attending): Promise<ApiResult<void>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const ev = s.events.find((e) => e.id === eventId);
    if (!ev) return err('漫展不存在');
    // 隐私开关关闭时默认不显示
    const profile = s.profiles.find((p) => p.id === me);
    if (!profile) return err('账号信息缺失');
    if (attending && !profile.show_attendance) {
      // 允许用户勾选"我会去"，但实际是否显示给别人看由开关控制
      // 这里只做登记
    }
    // upsert
    const idx = s.attendance.findIndex(
      (a) => a.event_id === eventId && a.user_id === me,
    );
    if (attending) {
      if (idx >= 0) {
        s.attendance[idx].intent = 'going';
      } else {
        s.attendance.push({ event_id: eventId, user_id: me, intent: 'going' });
      }
    } else {
      if (idx >= 0) s.attendance.splice(idx, 1);
    }
    writeStore(s);
    return result(null);
  },

  async countAttendance(eventId): Promise<ApiResult<number>> {
    const s = readStore();
    // 只统计 show_attendance 开启的用户
    const publicUsers = new Set(
      s.profiles.filter((p) => p.show_attendance).map((p) => p.id),
    );
    const n = s.attendance.filter(
      (a) => a.event_id === eventId && a.intent === 'going' && publicUsers.has(a.user_id),
    ).length;
    return result(n);
  },

  // --- 团队 ---

  async listTeams(): Promise<ApiResult<Team[]>> {
    const s = readStore();
    const counts = new Map<string, { c: number; r: number }>();
    for (const r of s.roles) {
      const cur = counts.get(r.team_id) ?? { c: 0, r: 0 };
      cur.r += 1;
      if (r.state === 'confirmed') cur.c += 1;
      counts.set(r.team_id, cur);
    }
    return result(
      s.teams.map((t) => {
        const c = counts.get(t.id);
        return {
          ...t,
          confirmed_count: c?.c ?? 0,
          role_count: c?.r ?? 0,
        };
      }),
    );
  },

  async listTeamsByEvent(eventId: UUID): Promise<ApiResult<Team[]>> {
    const s = readStore();
    const filtered = s.teams.filter((t) => t.event_id === eventId);
    const counts = new Map<string, { c: number; r: number }>();
    for (const r of s.roles) {
      if (!filtered.some((t) => t.id === r.team_id)) continue;
      const cur = counts.get(r.team_id) ?? { c: 0, r: 0 };
      cur.r += 1;
      if (r.state === 'confirmed') cur.c += 1;
      counts.set(r.team_id, cur);
    }
    return result(
      filtered.map((t) => {
        const c = counts.get(t.id);
        return {
          ...t,
          confirmed_count: c?.c ?? 0,
          role_count: c?.r ?? 0,
        };
      }),
    );
  },

  async getTeam(id: UUID): Promise<ApiResult<TeamWithRoles>> {
    const s = readStore();
    const team = s.teams.find((t) => t.id === id);
    if (!team) return err('团队不存在');
    const roles = s.roles
      .filter((r) => r.team_id === id)
      .sort((a, b) => a.sort - b.sort);
    const pm = profileMap(s);
    const leader = pm.get(team.leader_id);
    if (!leader) return err('团长信息缺失');
    const confirmed_count = roles.filter((r) => r.state === 'confirmed').length;
    return result({ ...team, roles, leader, confirmed_count });
  },

  async createTeam(input): Promise<ApiResult<Team>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const id = uuid();
    const team: Team = {
      id,
      name: input.name,
      ip: input.ip,
      event_id: input.event_id ?? null,
      city: input.city ?? null,
      capacity: input.capacity ?? 6,
      cooperation: input.cooperation ?? 'shoot',
      fee_mode: input.fee_mode ?? 'aa',
      intro: input.intro ?? null,
      leader_id: me,
      status: 'open',
      created_at: nowTs(),
    };
    s.teams.push(team);

    // 自动为这个团建一个 team 会话（只有 leader）
    const cid = `c-team-${id}`;
    s.conversations.push({
      id: cid,
      kind: 'team',
      ref_type: 'team',
      ref_id: id,
      last_msg_at: nowTs(),
      created_at: nowTs(),
    });
    s.conv_members.push({ conv_id: cid, user_id: me, last_read_at: nowTs() });

    writeStore(s);
    return result(team);
  },

  async updateTeam(id, patch): Promise<ApiResult<Team>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const t = s.teams.find((x) => x.id === id);
    if (!t) return err('团队不存在');
    if (t.leader_id !== me) return err('只有团长能修改团队信息');
    Object.assign(t, patch);
    writeStore(s);
    return result(t);
  },

  async deleteTeam(id): Promise<ApiResult<void>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const t = s.teams.find((x) => x.id === id);
    if (!t) return err('团队不存在');
    if (t.leader_id !== me) return err('只有团长能解散团队');
    s.teams = s.teams.filter((x) => x.id !== id);
    s.roles = s.roles.filter((r) => r.team_id !== id);
    s.applications = s.applications.filter((a) => a.team_id !== id);
    writeStore(s);
    return result(null);
  },

  // --- 槽位 ---

  async createRole(teamId, input): Promise<ApiResult<TeamRole>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const t = s.teams.find((x) => x.id === teamId);
    if (!t) return err('团队不存在');
    if (t.leader_id !== me) return err('只有团长能添加槽位');
    const maxSort = s.roles
      .filter((r) => r.team_id === teamId)
      .reduce((m, r) => Math.max(m, r.sort), -1);
    const role: TeamRole = {
      id: uuid(),
      team_id: teamId,
      name: input.name,
      kind: input.kind ?? 'role',
      state: input.state ?? 'recruiting',
      assignee_id: null,
      sort: input.sort ?? maxSort + 1,
      note: input.note ?? null,
    };
    s.roles.push(role);
    writeStore(s);
    return result(role);
  },

  async updateRole(id, patch): Promise<ApiResult<TeamRole>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const r = s.roles.find((x) => x.id === id);
    if (!r) return err('槽位不存在');
    const t = s.teams.find((x) => x.id === r.team_id);
    if (!t) return err('团队不存在');
    if (t.leader_id !== me) return err('只有团长能修改槽位');
    Object.assign(r, patch);
    writeStore(s);
    return result(r);
  },

  async deleteRole(id): Promise<ApiResult<void>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const r = s.roles.find((x) => x.id === id);
    if (!r) return err('槽位不存在');
    const t = s.teams.find((x) => x.id === r.team_id);
    if (!t) return err('团队不存在');
    if (t.leader_id !== me) return err('只有团长能删除槽位');
    if (r.state === 'confirmed') return err('已确认的槽位不能删除，先移除成员');
    s.roles = s.roles.filter((x) => x.id !== id);
    s.applications = s.applications.filter((a) => a.role_id !== id);
    writeStore(s);
    return result(null);
  },

  // --- 申请 ---

  async listApplications(roleId): Promise<ApiResult<ApplicationWithUser[]>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const r = s.roles.find((x) => x.id === roleId);
    if (!r) return err('槽位不存在');
    const t = s.teams.find((x) => x.id === r.team_id);
    if (!t) return err('团队不存在');
    if (t.leader_id !== me) return err('只有团长能查看申请列表');
    const pm = profileMap(s);
    const list = s.applications
      .filter((a) => a.role_id === roleId)
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
      .map((a) => ({ ...a, user: pm.get(a.user_id)! }))
      .filter((a) => a.user);
    return result(list);
  },

  async listApplicationsByTeam(teamId): Promise<ApiResult<Application[]>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const t = s.teams.find((x) => x.id === teamId);
    if (!t) return err('团队不存在');
    const list = s.applications
      .filter((a) => a.team_id === teamId)
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    // 所有成员都能看（为了阵容表上的申请数显示），也给非 leader 松绑
    void me;
    return result(list);
  },

  async listMyApplications(): Promise<ApiResult<Application[]>> {
    const s = readStore();
    const me = ensureCurrentUser();
    return result(
      s.applications
        .filter((a) => a.user_id === me)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
    );
  },

  async submitApplication(input): Promise<ApiResult<Application>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const role = s.roles.find((r) => r.id === input.role_id);
    if (!role) return err('槽位不存在');
    const team = s.teams.find((t) => t.id === input.team_id);
    if (!team) return err('团队不存在');
    if (team.id !== role.team_id) return err('槽位不属于这个团队');
    if (team.leader_id === me) return err('团长不能申请自己的槽位');
    if (role.state !== 'recruiting') return err('这个槽位不在招募中');

    // 同一人对同一槽位只能有一份 pending 申请
    const dup = s.applications.find(
      (a) => a.role_id === input.role_id && a.user_id === me && a.status === 'pending',
    );
    if (dup) return err('你对这个槽位已经有一份待审核申请了，不能重复提交');

    const app: Application = {
      id: uuid(),
      team_id: input.team_id,
      role_id: input.role_id,
      user_id: me,
      message: input.message ?? null,
      status: 'pending',
      created_at: nowTs(),
    };
    s.applications.push(app);
    writeStore(s);
    return result(app);
  },

  async withdrawApplication(id): Promise<ApiResult<void>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const a = s.applications.find((x) => x.id === id);
    if (!a) return err('申请不存在');
    if (a.user_id !== me) return err('只能撤回自己的申请');
    if (a.status !== 'pending') return err('已处理的申请不能撤回');
    a.status = 'withdrawn';
    writeStore(s);
    return result(null);
  },

  // 业务规则完整实现：
  // - accept：槽位=confirmed + assignee，同槽其他 pending 申请=rejected，申请人进团队会话
  // - reject：当前申请=rejected
  async reviewApplication(appId, decision): Promise<ApiResult<void>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const a = s.applications.find((x) => x.id === appId);
    if (!a) return err('申请不存在');
    const team = s.teams.find((t) => t.id === a.team_id);
    if (!team) return err('团队不存在');
    if (team.leader_id !== me) return err('只有团长能审核申请');
    if (a.status !== 'pending') return err('这条申请已处理');

    const role = s.roles.find((r) => r.id === a.role_id);
    if (!role) return err('槽位不存在');

    if (decision === 'accept') {
      a.status = 'accepted';
      role.state = 'confirmed';
      role.assignee_id = a.user_id;

      // 同槽其他 pending 申请一律 rejected
      s.applications
        .filter((x) => x.role_id === a.role_id && x.status === 'pending' && x.id !== appId)
        .forEach((x) => (x.status = 'rejected'));

      // 申请人进团队会话
      let cid = s.conversations.find(
        (c) => c.kind === 'team' && c.ref_type === 'team' && c.ref_id === team.id,
      )?.id;
      if (!cid) {
        cid = uuid();
        s.conversations.push({
          id: cid,
          kind: 'team',
          ref_type: 'team',
          ref_id: team.id,
          last_msg_at: nowTs(),
          created_at: nowTs(),
        });
        s.conv_members.push({ conv_id: cid, user_id: team.leader_id, last_read_at: nowTs() });
      }
      if (
        !s.conv_members.some((m) => m.conv_id === cid && m.user_id === a.user_id)
      ) {
        s.conv_members.push({ conv_id: cid, user_id: a.user_id, last_read_at: nowTs() });
      }
    } else if (decision === 'reject') {
      a.status = 'rejected';
    } else {
      return err('decision 只能是 accept 或 reject');
    }

    writeStore(s);
    return result(null);
  },

  // --- 团队筹备清单 ---

  async listTasks(teamId): Promise<ApiResult<TeamTask[]>> {
    const s = readStore();
    return result(s.tasks.filter((t) => t.team_id === teamId).sort((a, b) => a.sort - b.sort));
  },

  async toggleTaskDone(id, done): Promise<ApiResult<TeamTask>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const t = s.tasks.find((x) => x.id === id);
    if (!t) return err('任务不存在');
    const team = s.teams.find((tm) => tm.id === t.team_id);
    if (!team) return err('团队不存在');
    if (!memberOfTeam(s, team.id, me)) return err('只有团队成员能操作任务');
    t.done = done;
    writeStore(s);
    return result(t);
  },

  // --- 会话 ---

  async listConversations(): Promise<ApiResult<ConvWithLast[]>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const pm = profileMap(s);

    const myMemberships = s.conv_members.filter((m) => m.user_id === me);
    const myConvIds = new Set(myMemberships.map((m) => m.conv_id));

    const list: ConvWithLast[] = s.conversations
      .filter((c) => myConvIds.has(c.id))
      .sort((a, b) => (a.last_msg_at < b.last_msg_at ? 1 : -1))
      .map((c) => {
        const memberIds = s.conv_members.filter((m) => m.conv_id === c.id).map((m) => m.user_id);
        const members = memberIds.map((uid) => pm.get(uid)!).filter(Boolean);
        const last = [...s.messages]
          .filter((m) => m.conv_id === c.id)
          .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
        const myLastRead = myMemberships.find((m) => m.conv_id === c.id)?.last_read_at ?? '1970-01-01T00:00:00Z';
        const unread = s.messages.filter(
          (m) => m.conv_id === c.id && m.created_at > myLastRead && m.sender_id !== me,
        ).length;
        return { ...c, members, last_message: last, unread };
      });

    return result(list);
  },

  async getMessages(convId): Promise<ApiResult<Message[]>> {
    const s = readStore();
    const me = ensureCurrentUser();
    if (!s.conv_members.some((m) => m.conv_id === convId && m.user_id === me)) {
      return err('你不在这个会话里');
    }
    // 标记已读
    const member = s.conv_members.find((m) => m.conv_id === convId && m.user_id === me);
    if (member) {
      member.last_read_at = nowTs();
      writeStore(s);
    }
    return result(
      s.messages
        .filter((m) => m.conv_id === convId)
        .sort((a, b) => (a.created_at < b.created_at ? -1 : 1)),
    );
  },

  async sendMessage(convId, body, attachmentUrl): Promise<ApiResult<Message>> {
    const s = readStore();
    const me = ensureCurrentUser();
    if (!s.conv_members.some((m) => m.conv_id === convId && m.user_id === me)) {
      return err('你不在这个会话里');
    }
    const trimmed = (body ?? '').trim();
    if (!trimmed && !attachmentUrl) return err('消息内容不能为空（文字或图片至少一个）');

    const msg: Message = {
      id: uuid(),
      conv_id: convId,
      sender_id: me,
      body: trimmed || null,
      attachment_url: attachmentUrl ?? null,
      created_at: nowTs(),
    };
    s.messages.push(msg);

    const conv = s.conversations.find((c) => c.id === convId);
    if (conv) conv.last_msg_at = msg.created_at;

    writeStore(s);
    return result(msg);
  },

  // --- 打招呼 ---

  async listIncomingGreetings(): Promise<ApiResult<Greeting[]>> {
    const s = readStore();
    const me = ensureCurrentUser();
    return result(
      s.greetings
        .filter((g) => g.to_id === me)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
    );
  },

  async listOutgoingGreetings(): Promise<ApiResult<Greeting[]>> {
    const s = readStore();
    const me = ensureCurrentUser();
    return result(
      s.greetings
        .filter((g) => g.from_id === me)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
    );
  },

  // 业务规则完整实现：
  // - 未成年不能发
  // - 日上限 10
  // - 被拒 7 天静默
  async sendGreeting(input): Promise<ApiResult<Greeting>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const fromProfile = s.profiles.find((p) => p.id === me);
    if (!fromProfile) return err('账号信息缺失');
    const toProfile = s.profiles.find((p) => p.id === input.to);
    if (!toProfile) return err('目标用户不存在');

    // 内容长度校验 1-60
    if (!input.text.trim() || input.text.trim().length > 60) {
      return err('打招呼内容需在 1–60 字之间');
    }

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();

    // 日上限：成年人 10 条，未成年 3 条
    const todayCount = s.greetings.filter(
      (g) => g.from_id === me && g.created_at >= startOfDay,
    ).length;
    const dailyLimit = fromProfile.is_minor ? 3 : 10;
    if (todayCount >= dailyLimit) {
      return err(
        fromProfile.is_minor
          ? '未成年人账号每日主动发起上限 3 条'
          : '今日主动发起已达上限（10 条）',
      );
    }

    // 被拒 7 天静默
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const recentReject = s.greetings.find(
      (g) =>
        g.from_id === me &&
        g.to_id === input.to &&
        g.status === 'declined' &&
        g.created_at >= sevenDaysAgo,
    );
    if (recentReject) {
      return err('对方已拒绝，7 天内不能再次发起');
    }

    const greeting: Greeting = {
      id: uuid(),
      from_id: me,
      to_id: input.to,
      reason_type: input.reason_type,
      reason_id: input.reason_id ?? null,
      text: input.text.trim(),
      status: 'pending',
      conversation_id: null,
      created_at: nowTs(),
    };
    s.greetings.push(greeting);
    writeStore(s);
    return result(greeting);
  },

  async acceptGreeting(id): Promise<ApiResult<Conversation>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const g = s.greetings.find((x) => x.id === id);
    if (!g) return err('打招呼不存在');
    if (g.to_id !== me) return err('这不是发给你的打招呼');
    if (g.status !== 'pending') return err('这条打招呼已处理');

    const cid = uuid();
    s.conversations.push({
      id: cid,
      kind: 'dm',
      ref_type: g.reason_type,
      ref_id: g.reason_id,
      last_msg_at: nowTs(),
      created_at: nowTs(),
    });
    s.conv_members.push({ conv_id: cid, user_id: g.from_id, last_read_at: nowTs() });
    s.conv_members.push({ conv_id: cid, user_id: g.to_id, last_read_at: nowTs() });

    g.status = 'accepted';
    g.conversation_id = cid;

    writeStore(s);
    const created = s.conversations.find((c) => c.id === cid)!;
    return result(created);
  },

  async declineGreeting(id): Promise<ApiResult<void>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const g = s.greetings.find((x) => x.id === id);
    if (!g) return err('打招呼不存在');
    if (g.to_id !== me) return err('这不是发给你的打招呼');
    if (g.status !== 'pending') return err('这条打招呼已处理');
    g.status = 'declined';
    writeStore(s);
    return result(null);
  },

  // --- 约拍 ---

  async listBookings(): Promise<ApiResult<Booking[]>> {
    const s = readStore();
    const me = ensureCurrentUser();
    return result(
      s.bookings
        .filter((b) => b.client_id === me || b.provider_id === me)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
    );
  },

  // 约拍广场：所有 status='open' 的单，按 created_at 倒序
  async listOpenBookings(): Promise<ApiResult<Booking[]>> {
    const s = readStore();
    return result(
      s.bookings
        .filter((b) => b.status === 'open')
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
    );
  },

  // 我的单：当前用户作为 client 或 provider 的全部（含 confirmed / done / cancelled）
  async listMyBookings(): Promise<ApiResult<Booking[]>> {
    const s = readStore();
    const me = ensureCurrentUser();
    return result(
      s.bookings
        .filter((b) => b.client_id === me || b.provider_id === me)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
    );
  },

  async createBooking(input): Promise<ApiResult<Booking>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const meProfile = s.profiles.find((p) => p.id === me);

    // 场所类型白名单：只要 is_minor=true 就触发，和 guardian_state 无关（唯一硬拦点）
    if (meProfile?.is_minor && input.venue_type) {
      if (!['public', 'studio'].includes(input.venue_type)) {
        return err('未成年人的约拍地点只能是公共场所或摄影棚');
      }
    }

    if (!PROVIDER_KINDS.includes(input.kind)) {
      return err('服务类型只能是 photo / makeup / prop / retouch / costume 五选一');
    }
    const booking: Booking = {
      id: uuid(),
      kind: input.kind,
      event_id: input.event_id ?? null,
      team_id: input.team_id ?? null,
      client_id: me,
      provider_id: null,
      city: input.city,
      date: input.date,
      duration_h: input.duration_h ?? null,
      budget_min: input.budget_min ?? null,
      budget_max: input.budget_max ?? null,
      style: input.style ?? null,
      status: 'open',
      settle: 'none',
      cancel_rule: null,
      companion_relation: meProfile?.is_minor ? (input.companion_relation ?? null) : null,
      venue_type: meProfile?.is_minor ? (input.venue_type ?? null) : null,
      minor_declared: !!meProfile?.is_minor && meProfile.guardian_state === 'declared',
      created_at: nowTs(),
    };
    s.bookings.push(booking);
    writeStore(s);
    return result(booking);
  },

  async acceptBooking(bookingId: UUID): Promise<ApiResult<Booking>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const meProfile = s.profiles.find((p) => p.id === me);
    if (!meProfile?.accept_booking) return err('你还没开放接约拍，去「我的」页打开接受约拍邀约');
    const b = s.bookings.find((x) => x.id === bookingId);
    if (!b) return err('需求单不存在');
    if (b.status !== 'open') return err('需求单不是招募状态，不能接');
    b.provider_id = me;
    b.status = 'confirmed';
    writeStore(s);
    return result(b);
  },

  async markPaid(bookingId: UUID, who: 'client' | 'provider'): Promise<ApiResult<Booking>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const b = s.bookings.find((x) => x.id === bookingId);
    if (!b) return err('需求单不存在');
    if (who === 'client' && b.client_id !== me) return err('这不是你发的需求单');
    if (who === 'provider' && b.provider_id !== me) return err('这不是接给你的需求单');
    // 平台只给一个总 settle 字段（paid / received），双方各自勾一下
    b.settle = 'paid';
    writeStore(s);
    return result(b);
  },

  // --- 服务方 ---

  async getProvider(userId): Promise<ApiResult<ProviderProfile & Profile>> {
    const s = readStore();
    const profile = s.profiles.find((p) => p.id === userId);
    if (!profile) return err('用户不存在');
    const pp = s.provider_profiles.find((x) => x.user_id === userId);
    const merged = { user_id: profile.id, ...profile, kinds: pp?.kinds ?? [], base_city: pp?.base_city ?? null, price_min: pp?.price_min ?? null, price_max: pp?.price_max ?? null, intro: pp?.intro ?? null };
    return result(merged);
  },

  // --- 用户 ---

  async getProfile(id): Promise<ApiResult<Profile>> {
    const s = readStore();
    const p = s.profiles.find((x) => x.id === id);
    if (!p) return err('用户不存在');
    return result(p);
  },

  async updateProfile(patch): Promise<ApiResult<Profile>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const p = s.profiles.find((x) => x.id === me);
    if (!p) return err('账号不存在');
    Object.assign(p, patch);
    writeStore(s);
    return result(p);
  },

  // --- 事件提交 / 审核 ---

  async submitEvent(input: EventSubmitInput): Promise<ApiResult<Event>> {
    if (!input.name.trim()) return err('活动名称不能为空');
    if (input.name.length > 40) return err('活动名称不能超过 40 字');
    if (input.kind === 'other') {
      const ck = (input.custom_kind ?? '').trim();
      if (!ck) return err('自定义类型需填写活动类型名（2–8 字）');
      if (ck.length < 2 || ck.length > 8) return err('自定义类型需 2–8 字');
    }
    const s = readStore();
    const me = ensureCurrentUser();
    const ev: Event = {
      id: uuid(),
      name: input.name.trim(),
      kind: input.kind,
      custom_kind: input.kind === 'other' ? (input.custom_kind ?? '').trim() || null : null,
      city: input.city.trim(),
      venue: input.venue?.trim() ?? null,
      start_date: input.start_date,
      end_date: input.end_date ?? null,
      poster_url: null,
      official_url: input.official_url?.trim() ?? null,
      ticket_url: null,
      source: '用户提交',
      verified_at: null,
      status: 'pending',
      description: input.description?.trim() ?? null,
      created_at: nowTs(),
      demo: false,
    };
    s.events.push(ev);
    // 标签：输入即创建
    if (input.tag_names) {
      for (const name of input.tag_names) {
        const n = name.trim();
        if (!n) continue;
        let t = s.tags.find(
          (x) => x.name === n && x.kind === 'custom',
        );
        if (!t) {
          t = {
            id: uuid(),
            name: n,
            kind: 'custom',
            created_by: me,
            created_at: nowTs(),
            report_count: 0,
          };
          s.tags.push(t);
        }
        if (
          !s.taggings.find(
            (g) => g.tag_id === t!.id && g.target_type === 'event' && g.target_id === ev.id,
          )
        ) {
          s.taggings.push({
            tag_id: t.id,
            target_type: 'event',
            target_id: ev.id,
          });
        }
      }
    }
    writeStore(s);
    return result(ev);
  },

  async reviewEvent(eventId: UUID, decision: 'published' | 'rejected'): Promise<ApiResult<Event>> {
    const s = readStore();
    const ev = s.events.find((e) => e.id === eventId);
    if (!ev) return err('活动不存在');
    if (decision === 'published') {
      ev.status = 'published';
      ev.verified_at = nowTs();
    } else {
      s.events = s.events.filter((e) => e.id !== eventId);
    }
    writeStore(s);
    return result(ev);
  },

  // --- 标签 ---

  async listTags(): Promise<ApiResult<Tag[]>> {
    const s = readStore();
    return result(s.tags);
  },

  async listHotTags(): Promise<ApiResult<Tag[]>> {
    const s = readStore();
    const counts = new Map<string, number>();
    for (const t of s.taggings) counts.set(t.tag_id, (counts.get(t.tag_id) ?? 0) + 1);
    const sorted = [...s.tags]
      .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
      .slice(0, 8);
    return result(sorted);
  },

  async addTagging(
    tagName: string,
    targetType: 'team' | 'event' | 'booking',
    targetId: UUID,
  ): Promise<ApiResult<Tag>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const n = tagName.trim();
    if (!n || n.length > 12) return err('标签名 1-12 字');
    let t = s.tags.find((x) => x.name === n && x.kind === 'custom');
    if (!t) {
      t = {
        id: uuid(),
        name: n,
        kind: 'custom',
        created_by: me,
        created_at: nowTs(),
        report_count: 0,
      };
      s.tags.push(t);
    }
    if (
      !s.taggings.find(
        (g) => g.tag_id === t!.id && g.target_type === targetType && g.target_id === targetId,
      )
    ) {
      s.taggings.push({ tag_id: t.id, target_type: targetType, target_id: targetId });
      writeStore(s);
    }
    return result(t);
  },

  async removeTagging(
    tagId: UUID,
    targetType: 'team' | 'event' | 'booking',
    targetId: UUID,
  ): Promise<ApiResult<void>> {
    const s = readStore();
    s.taggings = s.taggings.filter(
      (g) => !(g.tag_id === tagId && g.target_type === targetType && g.target_id === targetId),
    );
    writeStore(s);
    return result(undefined);
  },

  async getTaggings(
    targetType: 'team' | 'event' | 'booking',
    targetId: UUID,
  ): Promise<ApiResult<Tag[]>> {
    const s = readStore();
    const tids = s.taggings
      .filter((g) => g.target_type === targetType && g.target_id === targetId)
      .map((g) => g.tag_id);
    return result(s.tags.filter((t) => tids.includes(t.id)));
  },

  // --- 搜索 ---

  async search(q: string): Promise<ApiResult<SearchGroups>> {
    const s = readStore();
    const raw = q.trim().toLowerCase();
    if (!raw) return result({ events: [], teams: [], bookings: [], users: [] });
    const words = raw.split(/\s+/).filter(Boolean);

    // 标签命中：用 join 后的标签名算一次，命中其中任意词就算标签命中
    const scoreByText = (texts: string[], tags: string[]): number => {
      let score = 0;
      const allLower = [...texts, ...tags].map((t) => t.toLowerCase()).filter(Boolean);
      // 标签命中（最高权重）
      for (const w of words) {
        if (tags.some((t) => t.toLowerCase().includes(w))) score += 8;
      }
      // 标题级（中等权重）
      for (const w of words) {
        if (allLower.slice(0, 2).some((t) => t.includes(w))) score += 4;
      }
      // 正文级（基础权重）
      for (const w of words) {
        if (allLower.some((t) => t.includes(w))) score += 1;
      }
      return score;
    };

    const getTags = (tt: 'team' | 'event' | 'booking', id: UUID) =>
      s.taggings
        .filter((g) => g.target_type === tt && g.target_id === id)
        .map((g) => s.tags.find((t) => t.id === g.tag_id)?.name ?? '');

    const events = s.events
      .filter((e) => e.status === 'published')
      .map((e) => {
        const tags = getTags('event', e.id);
        return {
          item: e,
          score: scoreByText(
            [e.name, e.city, e.venue ?? '', e.description ?? '', e.custom_kind ?? ''],
            tags,
          ),
        };
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score || b.item.start_date.localeCompare(a.item.start_date));

    const teams = s.teams
      .map((team) => {
        const ev = s.events.find((e) => e.id === team.event_id);
        const tags = getTags('team', team.id);
        return {
          item: team,
          score: scoreByText(
            [
              team.name,
              team.ip ?? '',
              team.intro ?? '',
              team.city ?? '',
              ev?.name ?? '',
            ],
            tags,
          ),
        };
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score || b.item.created_at.localeCompare(a.item.created_at));

    const bookings = s.bookings
      .map((b) => {
        const tags = getTags('booking', b.id);
        const kindText: Record<string, string> = {
          photo: '摄影', makeup: '妆造', prop: '道具', retouch: '后期', costume: '服装',
        };
        return {
          item: b,
          score: scoreByText(
            [kindText[b.kind], b.city, b.style ?? ''],
            tags,
          ),
        };
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score || b.item.created_at.localeCompare(a.item.created_at));

    // 第四组：用户。匹配昵称或短 ID（大小写不敏感），排除自己
    const meIdOrNull = getCurrentUserIdOrNull();
    const needle = q.trim().toLowerCase();
    const users: UserSearchResult[] = s.profiles
      .filter((p) => p.id !== meIdOrNull)
      .filter(
        (p) =>
          p.nickname.toLowerCase().includes(needle) ||
          p.handle.toLowerCase().includes(needle),
      )
      // handle 完全匹配排最前，其次昵称完全匹配，其余按昵称
      .sort((a, b) => {
        const aHandle = a.handle.toLowerCase() === needle ? 0 : 1;
        const bHandle = b.handle.toLowerCase() === needle ? 0 : 1;
        if (aHandle !== bHandle) return aHandle - bHandle;
        return a.nickname.localeCompare(b.nickname, 'zh');
      })
      .slice(0, 10)
      .map((p) => ({
        id: p.id,
        handle: p.handle,
        nickname: p.nickname,
        avatar_url: p.avatar_url,
        city: p.city,
        bio: p.bio,
        can_do: p.can_do,
        is_minor: p.is_minor,
      }));

    return result({ events, teams, bookings, users });
  },

  // --- 注册 / 账号 ---

  async checkNickname(nickname: string): Promise<ApiResult<{ available: boolean }>> {
    const s = readStore();
    const n = nickname.trim();
    if (!n) return err('昵称不能为空');
    if (n.length < 2 || n.length > 12) return err('昵称需 2–12 字');
    const dup = s.profiles.find((p) => p.nickname === n);
    return result({ available: !dup });
  },

  async register(input: RegistrationInput): Promise<ApiResult<Profile>> {
    const nickname = input.nickname.trim();
    if (nickname.length < 2 || nickname.length > 12) return err('昵称需 2–12 字');
    if (!input.city || !input.city.trim()) return err('请选择城市');
    if (!input.birth_year || input.birth_year < 1990 || input.birth_year > 2015) {
      return err('请填写出生年份');
    }
    const s = readStore();
    const dup = s.profiles.find((p) => p.nickname === nickname);
    if (dup) return err('这个昵称已经有人用了，换一个试试');

    const currentYear = new Date().getFullYear();
    const isMinor = currentYear - input.birth_year < 18;

    const id = 'u-' + uuid().slice(0, 8);
    const handle = generateHandle(new Set(s.profiles.map((p) => p.handle)));
    const profile: Profile = {
      id,
      handle,
      nickname,
      avatar_url: input.avatar_url ?? null,
      city: input.city.trim(),
      bio: input.bio?.trim() ? input.bio.trim().slice(0, 40) : null,
      birth_year: input.birth_year,
      is_minor: isMinor,
      can_do: input.can_do ?? [],
      interest_ips: [],
      privacy_hidden: false,
      accept_contact: true,
      show_attendance: true,
      accept_booking: true,
      guardian_state: 'none',
      guardian_relation: null,
      guardian_declared_at: null,
      created_at: nowTs(),
    };
    s.profiles.push(profile);
    writeStore(s);
    api.setCurrentUserId(id);
    return result(profile);
  },

  // --- 作品集 ---

  async listWorks(userId: UUID): Promise<ApiResult<ProfileWork[]>> {
    const s = readStore();
    const list = s.works
      .filter((w) => w.user_id === userId)
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    return result(list);
  },

  async addWork(input: PortfolioEntry): Promise<ApiResult<ProfileWork>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const mine = s.works.filter((w) => w.user_id === me);
    if (mine.length >= 6) {
      return err('演示版每个用户最多 6 张作品，正式版走云端存储');
    }
    if (!input.image_url) return err('图片不能为空');
    const w: ProfileWork = {
      id: uuid(),
      user_id: me,
      image_url: input.image_url,
      caption: input.caption?.trim() || null,
      ip_name: input.ip_name?.trim() || null,
      character_name: input.character_name?.trim() || null,
      created_at: nowTs(),
    };
    s.works.push(w);
    writeStore(s);
    return result(w);
  },

  async removeWork(workId: UUID): Promise<ApiResult<void>> {
    const s = readStore();
    const me = ensureCurrentUser();
    const w = s.works.find((x) => x.id === workId);
    if (!w) return err('作品不存在');
    if (w.user_id !== me) return err('只能删自己的作品');
    s.works = s.works.filter((x) => x.id !== workId);
    writeStore(s);
    return result(null);
  },

  // --- 地图 pin ---

  async listPins(): Promise<ApiResult<(GeoPin & { nickname: string; avatar_url: string | null; city: string; is_minor: boolean })[]>> {
    const s = readStore();
    const pm = profileMap(s);
    // 过滤掉隐身的
    const list = s.geo_pins
      .filter((pin) => {
        const p = pm.get(pin.user_id);
        return !!p && !p.privacy_hidden;
      })
      .map((pin) => {
        const p = pm.get(pin.user_id)!;
        return {
          ...pin,
          nickname: p.nickname,
          avatar_url: p.avatar_url,
          city: p.city ?? '',
          is_minor: p.is_minor,
        };
      });
    return result(list);
  },

  async upsertMyPin(input): Promise<ApiResult<GeoPin>> {
    const s = readStore();
    const me = ensureCurrentUser();
    if (!Number.isFinite(input.lat) || !Number.isFinite(input.lng)) {
      return err('经纬度无效');
    }
    if (input.lat < -90 || input.lat > 90) return err('纬度超出范围');
    if (input.lng < -180 || input.lng > 180) return err('经度超出范围');
    if (!['street', 'district', 'city'].includes(input.precision)) {
      return err('精度值无效');
    }
    const meProfile = s.profiles.find((p) => p.id === me);
    if (meProfile?.is_minor && input.precision === 'street') {
      return err('未成年账号不能设置「街道」精度');
    }
    const idx = s.geo_pins.findIndex((p) => p.user_id === me);
    const pin: GeoPin = {
      user_id: me,
      lat: input.lat,
      lng: input.lng,
      precision: input.precision,
      updated_at: nowTs(),
    };
    if (idx >= 0) s.geo_pins[idx] = pin;
    else s.geo_pins.push(pin);
    writeStore(s);
    return result(pin);
  },

  async removeMyPin(): Promise<ApiResult<void>> {
    const s = readStore();
    const me = ensureCurrentUser();
    s.geo_pins = s.geo_pins.filter((p) => p.user_id !== me);
    writeStore(s);
    return result(null);
  },
};

// ============================================================
// 重置（开发用，可在控制台 localStorage.setItem 后调）
// ============================================================

export function resetMock(): void {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(CURRENT_USER_KEY);
  // 重置后回到未登录态，由路由守卫把用户送到 /welcome
}
