-- ============================================================
-- CosLink · 数据模型规格（Supabase / Postgres 15）
--
-- 【这是规格，不是最终实现】
-- TRAE 应当读这份文件理解设计意图，然后自己写出 migration，
-- 并逐条对照下面的表、关系、权限策略做自检。
-- 直接整段复制执行也可以，但那样就不算 TRAE 写的了。
-- ============================================================


-- ------------------------------------------------------------
-- 0. 枚举
-- ------------------------------------------------------------
do $$ begin create type team_role_state as enum
  ('closed','recruiting','reviewing','confirmed','left'); exception when duplicate_object then null; end $$;

do $$ begin create type application_status as enum
  ('pending','accepted','rejected','withdrawn'); exception when duplicate_object then null; end $$;

do $$ begin create type conv_kind as enum ('team','inquiry','dm'); exception when duplicate_object then null; end $$;

do $$ begin create type greet_status as enum ('pending','accepted','declined','expired'); exception when duplicate_object then null; end $$;

do $$ begin create type booking_status as enum ('draft','confirmed','done','cancelled'); exception when duplicate_object then null; end $$;


-- ------------------------------------------------------------
-- 1. 用户
-- ------------------------------------------------------------
create table if not exists profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  nickname      text not null,
  avatar_url    text,
  city          text,
  bio           text,
  birth_year    int,
  -- 未成年标记：应用层在创建资料时按 birth_year 计算后写入。
  -- 不用 generated column，因为 date_part(now()) 不是 immutable 函数。
  is_minor      boolean not null default false,
  accept_contact boolean not null default false,   -- 接受扩列
  show_attendance boolean not null default false,  -- 活动页显示"我会去"
  accept_booking  boolean not null default false,  -- 接受约拍邀约
  created_at    timestamptz not null default now()
);

create table if not exists user_interests (
  id        bigserial primary key,
  user_id   uuid not null references profiles(id) on delete cascade,
  ip        text not null,
  character text,
  unique (user_id, ip, character)
);

create table if not exists portfolios (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  url        text not null,
  caption    text,
  ip         text,
  character  text,
  visibility text not null default 'private',  -- public | private
  created_at timestamptz not null default now()
);


-- ------------------------------------------------------------
-- 2. 漫展
-- ------------------------------------------------------------
create table if not exists events (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  city         text not null,
  venue        text,
  start_date   date not null,
  end_date     date,
  poster_url   text,
  official_url text,          -- 必填项，AI 不得编造
  ticket_url   text,
  source       text,          -- 来源说明
  verified_at  timestamptz,   -- 人工核实时间
  created_at   timestamptz not null default now()
);

create table if not exists event_attendance (
  event_id  uuid references events(id) on delete cascade,
  user_id   uuid references profiles(id) on delete cascade,
  intent    text not null default 'want',  -- want | going | cancelled
  primary key (event_id, user_id)
);


-- ------------------------------------------------------------
-- 3. 团队（核心）
-- ------------------------------------------------------------
create table if not exists teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  ip          text not null,
  event_id    uuid references events(id) on delete set null,
  city        text,
  capacity    int  not null default 6,
  cooperation text not null default 'shoot',   -- shoot(团片) | visit(逛展)
  fee_mode    text not null default 'aa',      -- aa | negotiate
  intro       text,
  leader_id   uuid not null references profiles(id) on delete cascade,
  status      text not null default 'open',    -- open | full | closed
  created_at  timestamptz not null default now()
);

create table if not exists team_roles (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references teams(id) on delete cascade,
  name        text not null,
  kind        text not null default 'role',    -- role(角色) | crew(岗位)
  state       team_role_state not null default 'recruiting',
  assignee_id uuid references profiles(id) on delete set null,
  sort        int not null default 0,
  note        text
);

create table if not exists applications (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references teams(id) on delete cascade,
  role_id    uuid not null references team_roles(id) on delete cascade,
  user_id    uuid not null references profiles(id) on delete cascade,
  message    text,
  status     application_status not null default 'pending',
  created_at timestamptz not null default now()
);
-- 同一人对同一槽位只能有一份待审申请
create unique index if not exists uniq_pending_application
  on applications (role_id, user_id) where status = 'pending';

create table if not exists team_tasks (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references teams(id) on delete cascade,
  title       text not null,
  done        boolean not null default false,
  assignee_id uuid references profiles(id) on delete set null,
  sort        int not null default 0
);


-- ------------------------------------------------------------
-- 4. 会话与消息
-- ------------------------------------------------------------
create table if not exists conversations (
  id          uuid primary key default gen_random_uuid(),
  kind        conv_kind not null,
  ref_type    text,          -- team | booking | event | portfolio
  ref_id      uuid,
  last_msg_at timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

create table if not exists conversation_members (
  conv_id      uuid references conversations(id) on delete cascade,
  user_id      uuid references profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conv_id, user_id)
);

create table if not exists messages (
  id           uuid primary key default gen_random_uuid(),
  conv_id      uuid not null references conversations(id) on delete cascade,
  sender_id    uuid not null references profiles(id) on delete cascade,
  body         text,
  attachment_url text,
  created_at   timestamptz not null default now()
);
create index if not exists idx_messages_conv on messages (conv_id, created_at desc);

-- 陌生人必须"带事由打招呼"，被接受后才建会话
create table if not exists greetings (
  id              uuid primary key default gen_random_uuid(),
  from_id         uuid not null references profiles(id) on delete cascade,
  to_id           uuid not null references profiles(id) on delete cascade,
  reason_type     text not null,   -- team_role | booking | event | portfolio
  reason_id       uuid,
  text            text not null,
  status          greet_status not null default 'pending',
  conversation_id uuid references conversations(id) on delete set null,
  created_at      timestamptz not null default now(),
  check (length(text) <= 60)
);


-- ------------------------------------------------------------
-- 5. 约拍（平台不碰钱）
-- ------------------------------------------------------------
create table if not exists provider_profiles (
  user_id    uuid primary key references profiles(id) on delete cascade,
  kinds      text[] not null default '{}',   -- photo|makeup|prop|retouch|costume
  base_city  text,
  price_min  int,
  price_max  int,
  intro      text,
  -- 服务类型只能是这五类之一，不允许自由输入
  constraint kinds_whitelist check (
    kinds <@ array['photo','makeup','prop','retouch','costume']::text[]
  )
);

create table if not exists provider_availability (
  user_id uuid references profiles(id) on delete cascade,
  date    date not null,
  state   text not null default 'free',   -- free | booked | off
  primary key (user_id, date)
);

create table if not exists bookings (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null,          -- photo|makeup|prop|retouch|costume
  event_id    uuid references events(id) on delete set null,
  team_id     uuid references teams(id) on delete set null,
  client_id   uuid not null references profiles(id) on delete cascade,
  provider_id uuid references profiles(id) on delete set null,
  city        text not null,
  date        date not null,
  duration_h  numeric(4,1),
  budget_min  int,
  budget_max  int,
  style       text,
  status      booking_status not null default 'draft',
  settle      text not null default 'none',   -- none | paid | received
  cancel_rule text,
  created_at  timestamptz not null default now(),
  constraint kind_whitelist check (kind in ('photo','makeup','prop','retouch','costume'))
);


-- ------------------------------------------------------------
-- 6. 治理
-- ------------------------------------------------------------
create table if not exists reports (
  id          uuid primary key default gen_random_uuid(),
  target_type text not null,
  target_id   uuid not null,
  reporter_id uuid not null references profiles(id) on delete cascade,
  reason      text not null,
  status      text not null default 'open',
  created_at  timestamptz not null default now()
);

create table if not exists moderation_logs (
  id          bigserial primary key,
  target_type text,
  target_id   uuid,
  action      text,
  operator    text,
  created_at  timestamptz not null default now()
);


-- ============================================================
-- 7. 权限（RLS）—— 这一节是整个后端最重要的部分
-- ============================================================

alter table profiles              enable row level security;
alter table user_interests        enable row level security;
alter table portfolios            enable row level security;
alter table events                enable row level security;
alter table event_attendance      enable row level security;
alter table teams                 enable row level security;
alter table team_roles            enable row level security;
alter table applications          enable row level security;
alter table team_tasks            enable row level security;
alter table conversations         enable row level security;
alter table conversation_members  enable row level security;
alter table messages              enable row level security;
alter table greetings             enable row level security;
alter table provider_profiles     enable row level security;
alter table provider_availability enable row level security;
alter table bookings              enable row level security;
alter table reports               enable row level security;

-- 辅助函数：避开策略里的自引用递归
create or replace function is_team_leader(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from teams t where t.id = tid and t.leader_id = auth.uid());
$$;

create or replace function is_conv_member(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversation_members m
                 where m.conv_id = cid and m.user_id = auth.uid());
$$;

-- profiles
create policy p_profiles_read on profiles for select to authenticated using (true);
create policy p_profiles_write on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- portfolios：公开的谁都能看，私密的只有本人
create policy p_port_read on portfolios for select to authenticated
  using (visibility = 'public' or user_id = auth.uid());
create policy p_port_write on portfolios for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- events：只读（写入走 service role）
create policy p_events_read on events for select to authenticated using (true);

create policy p_attend_all on event_attendance for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- teams：所有人可读；只有团长能改
create policy p_teams_read on teams for select to authenticated using (true);
create policy p_teams_insert on teams for insert to authenticated
  with check (leader_id = auth.uid());
create policy p_teams_update on teams for update to authenticated
  using (leader_id = auth.uid()) with check (leader_id = auth.uid());
create policy p_teams_delete on teams for delete to authenticated
  using (leader_id = auth.uid());

-- team_roles：读公开；写仅团长
create policy p_roles_read on team_roles for select to authenticated using (true);
create policy p_roles_write on team_roles for all to authenticated
  using (is_team_leader(team_id)) with check (is_team_leader(team_id));

-- applications：自己能看自己的，团长能看本团的
create policy p_app_read on applications for select to authenticated
  using (user_id = auth.uid() or is_team_leader(team_id));
create policy p_app_insert on applications for insert to authenticated
  with check (user_id = auth.uid() and not is_team_leader(team_id));
create policy p_app_update on applications for update to authenticated
  using (is_team_leader(team_id) or user_id = auth.uid())
  with check (is_team_leader(team_id) or user_id = auth.uid());

-- team_tasks：团队成员都能读，团长能写
create policy p_tasks_read on team_tasks for select to authenticated
  using (is_team_leader(team_id) or exists (
    select 1 from team_roles r where r.team_id = team_tasks.team_id
      and r.assignee_id = auth.uid() and r.state = 'confirmed'));
create policy p_tasks_write on team_tasks for all to authenticated
  using (is_team_leader(team_id)) with check (is_team_leader(team_id));

-- 会话与消息
create policy p_conv_read on conversations for select to authenticated
  using (is_conv_member(id));
create policy p_cm_read on conversation_members for select to authenticated
  using (user_id = auth.uid() or is_conv_member(conv_id));
create policy p_msg_read on messages for select to authenticated
  using (is_conv_member(conv_id));
create policy p_msg_insert on messages for insert to authenticated
  with check (sender_id = auth.uid() and is_conv_member(conv_id));

-- 打招呼：只能看收发双方的；不能直接 insert（必须走 RPC 做风控）
create policy p_greet_read on greetings for select to authenticated
  using (from_id = auth.uid() or to_id = auth.uid());

-- 服务方
create policy p_provider_read on provider_profiles for select to authenticated
  using (exists (select 1 from profiles p
                 where p.id = provider_profiles.user_id and p.is_minor = false));
create policy p_provider_write on provider_profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy p_avail_read on provider_availability for select to authenticated using (true);
create policy p_avail_write on provider_availability for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 约拍
create policy p_book_read on bookings for select to authenticated
  using (client_id = auth.uid() or provider_id = auth.uid());
create policy p_book_insert on bookings for insert to authenticated
  with check (client_id = auth.uid());
create policy p_book_update on bookings for update to authenticated
  using (client_id = auth.uid() or provider_id = auth.uid())
  with check (client_id = auth.uid() or provider_id = auth.uid());

-- 举报
create policy p_report_insert on reports for insert to authenticated
  with check (reporter_id = auth.uid());
create policy p_report_read on reports for select to authenticated
  using (reporter_id = auth.uid());


-- ============================================================
-- 8. 事务型 RPC —— 把"多步且必须原子"的操作收到服务端
-- ============================================================

-- 8.1 审核申请：通过后自动确认槽位、拒绝同槽其他申请、拉进团队会话
create or replace function review_application(app_id uuid, decision text)
returns void language plpgsql security definer set search_path = public as $$
declare
  a applications; cid uuid;
begin
  select * into a from applications where id = app_id;
  if not found then raise exception '申请不存在'; end if;
  if not is_team_leader(a.team_id) then raise exception '只有团长可以审核'; end if;
  if a.status <> 'pending' then raise exception '这条申请已处理'; end if;

  if decision = 'accept' then
    update applications set status = 'accepted' where id = app_id;
    update team_roles set state = 'confirmed', assignee_id = a.user_id where id = a.role_id;
    update applications set status = 'rejected'
      where role_id = a.role_id and status = 'pending' and id <> app_id;

    select id into cid from conversations
      where kind = 'team' and ref_type = 'team' and ref_id = a.team_id limit 1;
    if cid is null then
      insert into conversations(kind, ref_type, ref_id)
        values ('team','team',a.team_id) returning id into cid;
      insert into conversation_members(conv_id, user_id)
        select cid, t.leader_id from teams t where t.id = a.team_id;
    end if;
    insert into conversation_members(conv_id, user_id)
      values (cid, a.user_id) on conflict do nothing;
  elsif decision = 'reject' then
    update applications set status = 'rejected' where id = app_id;
  else
    raise exception 'decision 只能是 accept 或 reject';
  end if;
end $$;

-- 8.2 发打招呼：在服务端做风控
create or replace function send_greeting(
  p_to uuid, p_reason_type text, p_reason_id uuid, p_text text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me profiles; today_count int; gid uuid;
begin
  select * into me from profiles where id = auth.uid();
  if not found then raise exception '请先完善资料'; end if;
  if me.is_minor then
    raise exception '未成年人账号暂不能主动发起私信';
  end if;
  if (now() - me.created_at) < interval '24 hours' then
    raise exception '账号注册满 24 小时后才能主动发起';
  end if;
  if length(coalesce(p_text,'')) = 0 or length(p_text) > 60 then
    raise exception '打招呼内容需在 1–60 字之间';
  end if;
  select count(*) into today_count from greetings
    where from_id = auth.uid() and created_at > date_trunc('day', now());
  if today_count >= 10 then
    raise exception '今日主动发起已达上限（10 条）';
  end if;
  if exists (select 1 from greetings where from_id = auth.uid() and to_id = p_to
             and status = 'declined' and created_at > now() - interval '7 days') then
    raise exception '对方已拒绝，7 天内不能再次发起';
  end if;

  insert into greetings(from_id, to_id, reason_type, reason_id, text)
    values (auth.uid(), p_to, p_reason_type, p_reason_id, p_text)
    returning id into gid;
  return gid;
end $$;

-- 8.3 接受打招呼：建立会话
create or replace function accept_greeting(gid uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare g greetings; cid uuid;
begin
  select * into g from greetings
    where id = gid and to_id = auth.uid() and status = 'pending';
  if not found then raise exception '无效的打招呼'; end if;

  insert into conversations(kind, ref_type, ref_id)
    values ('dm', g.reason_type, g.reason_id) returning id into cid;
  insert into conversation_members(conv_id, user_id)
    values (cid, g.from_id), (cid, g.to_id);
  update greetings set status = 'accepted', conversation_id = cid where id = gid;
  return cid;
end $$;


-- ============================================================
-- 9. 自检清单（TRAE 写完后逐条对照）
-- ============================================================
-- [ ] 17 张表全部建好，外键与级联正确
-- [ ] 每张表都 enable row level security
-- [ ] 非团长无法修改 teams / team_roles / applications 的审核状态
-- [ ] 非会话成员无法读取 messages
-- [ ] greetings 无法直接 insert（只能走 send_greeting）
-- [ ] review_application 通过后：槽位=confirmed、同槽其他申请=rejected、申请人进团队会话
-- [ ] 未成年账号调用 send_greeting 会被拒绝
-- [ ] bookings 的 kind 只能取五个白名单值
