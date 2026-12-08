-- =====================================================================
-- 신령섬 수호대 — 운영 서버를 보안 구조로 옮기기 (한 번만 실행)
-- dotori-village 프로젝트의 SQL Editor 에서 실행. 전체가 한 덩어리로 실행되어, 중간에 오류가 나면 아무것도 바뀌지 않는다.
--
-- 하는 일
--  1) 옮기기 직전 상태를 비공개 백업 표에 남긴다 (비밀번호 평문은 남기지 않는다)
--  2) 학생 비밀번호를 암호화(bcrypt)해서 따로 옮기고, 평문 칸은 지운다. 비어 있던 계정은 '초기화됨' 그대로.
--  3) 예전 '누구나 읽고 쓰기' 규칙 · 앱 입장 코드 · 선생님 비밀번호 칸을 없앤다
--  4) 보안 구조(1-secure-base.sql 과 같은 내용)를 설치한다
--  5) 지금 있는 반마다 학생용 반 코드 · 선생님 코드를 만든다. '5-1' 만 열고 나머지는 멈춰 둔다 (관리자 화면에서 다시 열 수 있음)
--     → 마지막 결과 표에 코드가 나온다. 선생님 코드는 이때 한 번만 보이니 꼭 적어 두기.
--
-- 다른 앱(선생님 캘린더 cal_* · 요리 cooking_* · 그림 퀴즈 · 평등한 말)의 표·함수·규칙은 건드리지 않는다.
-- =====================================================================

begin;
set local search_path = public, extensions;

-- 안전장치: 이미 옮긴 서버이거나 신령섬 서버가 아니면 멈춘다
do $$
begin
  if to_regclass('public.villages') is null
     or not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'villages' and column_name = 'pin') then
    raise exception '이미 옮긴 서버이거나 신령섬 서버가 아니에요. 아무것도 바꾸지 않았어요.';
  end if;
end $$;

create extension if not exists pgcrypto with schema extensions;

/* 1) 옮기기 직전 백업 (비공개 표) */
create table if not exists public.backup_rows (
  snap_date date not null,
  tbl text not null,
  key text not null,
  data jsonb not null,
  taken_at timestamptz not null default now(),
  primary key (snap_date, tbl, key)
);
alter table public.backup_rows enable row level security;
revoke all on public.backup_rows from anon, authenticated;

insert into public.backup_rows (snap_date, tbl, key, data)
  select (now() at time zone 'Asia/Seoul')::date, 'pre-secure:villages', v.class_code || '|' || v.name, to_jsonb(v) - 'pin'
    from public.villages v on conflict do nothing;
insert into public.backup_rows (snap_date, tbl, key, data)
  select (now() at time zone 'Asia/Seoul')::date, 'pre-secure:classes', c.code, to_jsonb(c) - 'teacher_pin'
    from public.classes c on conflict do nothing;

/* 2) 반 · 마을 칸 맞추기 */
alter table public.classes add column if not exists title text not null default '';
alter table public.classes add column if not exists homework text not null default '';
alter table public.classes add column if not exists arcade_enabled boolean not null default true;
alter table public.classes add column if not exists mission jsonb not null default '{}'::jsonb;
alter table public.classes add column if not exists questions jsonb not null default '[]'::jsonb;
alter table public.classes add column if not exists lunch jsonb not null default '{}'::jsonb;
alter table public.classes add column if not exists control jsonb not null default '{}'::jsonb;
alter table public.classes add column if not exists updated_at timestamptz not null default now();
update public.classes set title = code where title = '';

alter table public.villages add column if not exists quiz_correct int not null default 0;
alter table public.villages add column if not exists quiz_wrong int not null default 0;
alter table public.villages add column if not exists last_seen timestamptz;
alter table public.villages add column if not exists rev bigint not null default 0;
alter table public.villages add column if not exists name_at timestamptz;

/* 3) 학생 비밀번호: 암호화해서 옮기고 평문 칸 지우기 */
create table if not exists public.student_keys (
  village_id uuid primary key references public.villages(id) on delete cascade,
  pin_hash text,
  fails int not null default 0,
  locked_until timestamptz
);
alter table public.student_keys enable row level security;
insert into public.student_keys (village_id, pin_hash)
  select id, case when coalesce(pin, '') = '' then null else crypt(pin, gen_salt('bf', 8)) end
    from public.villages
  on conflict (village_id) do nothing;
alter table public.villages drop column pin;

/* 4) 예전 규칙 · 입장 코드 · 선생님 비밀번호 없애기 */
drop policy if exists "classes open" on public.classes;
drop policy if exists "villages open" on public.villages;
drop policy if exists "grants open" on public.grants;
drop policy if exists "worksheets open" on public.worksheets;
drop policy if exists "submissions open" on public.submissions;
drop policy if exists "omok_stats open" on public.omok_stats;
drop policy if exists "tower_stats open" on public.tower_stats;
alter table public.classes drop column if exists teacher_pin;
drop function if exists public.check_app_code(text);
drop function if exists public.raid_finish(text, boolean, integer);   -- 검사 없는 옛 버전
delete from public.app_config where key = 'code';

-- 이 아래는 1-secure-base.sql 과 같다 (표는 이미 있으면 그대로 두고, 함수·규칙·권한을 새로 깐다)

-- =====================================================================
-- 신령섬 수호대 — 보안 서버 (새 프로젝트에 처음 설치할 때 한 번 실행)
-- Supabase 대시보드 → SQL Editor → 붙여넣고 RUN. 여러 번 실행해도 안전하다.
--
-- 들어오는 방법
--  · 학생   : 반 코드(예: K7Q-M4P) + 이름 + 숫자 4자리 비밀번호 → student_login()
--  · 선생님 : 선생님 코드(예: 4KD7-QX2M-9TPA, 반마다 하나) → teacher_login()
--  · 관리자 : 관리자 코드 → admin_login()  (반 만들기 · 코드 다시 발급 · 반 멈추기)
--  모든 기기는 먼저 Supabase 익명 로그인을 하고(기기마다 auth.uid() 가 생긴다),
--  위 함수가 코드·비밀번호를 서버에서 확인한 뒤에야 그 uid 를 반·학생에 이어 준다(members 표).
--
-- 지키는 것
--  · 비밀번호·코드는 서버만 확인한다 (학생 비밀번호는 bcrypt, 선생님 코드는 sha256 으로만 저장).
--  · 학생 비밀번호 5번 틀리면 5분 잠금, 한 기기가 10분에 10번 넘게 틀리면 10분 쉬기.
--  · 같은 반만 읽기, 자기 마을만 고치기, 반 설정은 그 반 선생님만.
--  · 실시간 방(광장·마을·보스·수비대·레이드)도 같은 반만 들어온다 (Realtime 비공개 채널).
--  · 관리자는 반 목록·학생 수만 본다 (학생 마을·이름은 못 본다).
--  · 한 번 들어오면 학생·관리자는 12시간, 선생님은 30일 동안 그 기기에서 이어진다 (공용 기기에 오래 남지 않게).
--
-- 관리자 코드는 이 파일에 없다 (저장소가 공개라서). 실행한 뒤 SQL Editor 에서 따로:
--    select public.admin_set_code('여기에-긴-관리자-코드');
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

/* ───────────── 표 ───────────── */

-- 반 (학생도 읽는 칸만 — 코드·비밀값은 class_keys 에 따로)
create table if not exists public.classes (
  code text primary key,                       -- 안에서만 쓰는 반 이름표 (실시간 방 이름에도 들어간다)
  title text not null default '',              -- 보이는 이름 (예: OO초 5학년 3반)
  homework text not null default '',
  arcade_enabled boolean not null default true,
  mission jsonb not null default '{}'::jsonb,
  questions jsonb not null default '[]'::jsonb,
  lunch jsonb not null default '{}'::jsonb,
  control jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 반의 비밀값 (정책 없음 = 앱은 못 읽는다. 아래 함수만 쓴다)
create table if not exists public.class_keys (
  code text primary key references public.classes(code) on delete cascade,
  join_code text not null unique,              -- 학생용 반 코드 (대문자·숫자 6자, 보여 줄 때 XXX-XXX)
  teacher_hash text not null unique,           -- 선생님 코드의 sha256
  active boolean not null default true,        -- false 면 그 반은 아무도 못 들어온다
  created_at timestamptz not null default now()
);

-- 마을 (학생 한 명에 한 줄)
create table if not exists public.villages (
  id uuid primary key default gen_random_uuid(),
  class_code text not null references public.classes(code) on delete cascade,
  name text not null,
  coins int not null default 30,
  items jsonb not null default '[]'::jsonb,
  quiz_correct int not null default 0,
  quiz_wrong int not null default 0,
  last_seen timestamptz,
  rev bigint not null default 0,
  name_at timestamptz,                         -- 학생이 스스로 이름을 바꾼 때 (한 달에 한 번)
  updated_at timestamptz not null default now(),
  unique (class_code, name)
);

-- 학생 비밀번호 (정책 없음)
create table if not exists public.student_keys (
  village_id uuid primary key references public.villages(id) on delete cascade,
  pin_hash text,                               -- null = 선생님이 초기화함 → 다음에 넣는 번호가 새 비밀번호
  fails int not null default 0,
  locked_until timestamptz
);

-- 이 기기(익명 uid)가 누구인지: 학생 / 선생님 / 관리자 (한 기기가 학생이면서 선생님일 수도 있다)
create table if not exists public.members (
  uid uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('student', 'teacher', 'admin')),
  class_code text references public.classes(code) on delete cascade,
  village_id uuid references public.villages(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (uid, kind)
);
create index if not exists members_village_idx on public.members (village_id);

-- 코드·비밀번호를 자꾸 틀리는 기기 (정책 없음)
create table if not exists public.login_fails (
  uid uuid primary key,
  n int not null default 0,
  first_at timestamptz not null default now()
);

-- 관리자 코드 등 서버 설정 (정책 없음)
create table if not exists public.app_config (
  key text primary key,
  value text not null
);

-- 선생님 → 학생 도토리 지급
create table if not exists public.grants (
  id uuid primary key default gen_random_uuid(),
  class_code text not null references public.classes(code) on delete cascade,
  student text not null default '*',           -- '*' = 반 전체
  amount int not null,
  reason text not null default '',
  created_at timestamptz not null default now(),
  consumed_by text[] not null default '{}'
);
create index if not exists grants_class_idx on public.grants (class_code, created_at desc);

-- 학습지 · 제출물
create table if not exists public.worksheets (
  id uuid primary key default gen_random_uuid(),
  class_code text not null references public.classes(code) on delete cascade,
  title text not null,
  file_path text not null,
  pages int not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists worksheets_class_idx on public.worksheets (class_code, created_at desc);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  worksheet_id uuid not null references public.worksheets(id) on delete cascade,
  class_code text not null,
  student text not null,
  strokes jsonb not null default '{}'::jsonb,
  status text not null default 'draft',
  submitted_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (worksheet_id, student)
);
create index if not exists submissions_class_idx on public.submissions (class_code, worksheet_id);

-- 오목 · 탑 기록
create table if not exists public.omok_stats (
  class_code text not null,
  student text not null,
  week int not null,
  points int not null default 0,
  wins int not null default 0,
  losses int not null default 0,
  draws int not null default 0,
  rewarded jsonb not null default '{}'::jsonb,
  pairs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (class_code, student, week)
);

create table if not exists public.tower_stats (
  class_code text not null,
  student text not null,
  best int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (class_code, student)
);

-- 학급 레이드 (함수로만)
create table if not exists public.raid_runs (
  class_code text not null,
  week text not null,
  tries int not null default 0,
  cleared boolean not null default false,
  best_phase int not null default 0,
  mvp text not null default '',
  mvp_dmg int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (class_code, week)
);

-- 매일 백업 (정책 없음)
create table if not exists public.backup_rows (
  snap_date date not null,
  tbl text not null,
  key text not null,
  data jsonb not null,
  taken_at timestamptz not null default now(),
  primary key (snap_date, tbl, key)
);

alter table public.classes      enable row level security;
alter table public.class_keys   enable row level security;
alter table public.villages     enable row level security;
alter table public.student_keys enable row level security;
alter table public.members      enable row level security;
alter table public.login_fails  enable row level security;
alter table public.app_config   enable row level security;
alter table public.grants       enable row level security;
alter table public.worksheets   enable row level security;
alter table public.submissions  enable row level security;
alter table public.omok_stats   enable row level security;
alter table public.tower_stats  enable row level security;
alter table public.raid_runs    enable row level security;
alter table public.backup_rows  enable row level security;

/* ───────────── 판 번호 (저장 충돌 막기) ───────────── */

create or replace function public.villages_bump_rev()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.coins is distinct from old.coins or new.items is distinct from old.items then
    new.rev := old.rev + 1;
  else
    new.rev := old.rev;
  end if;
  return new;
end $$;

drop trigger if exists villages_bump_rev on public.villages;
create trigger villages_bump_rev before update on public.villages
  for each row execute function public.villages_bump_rev();

/* ───────────── 작은 도우미 ───────────── */

-- 코드 다듬기: 대문자로, 글자·숫자만 (K7Q-m4p → K7QM4P)
create or replace function public._norm(t text) returns text
language sql immutable set search_path = public as $$
  select upper(regexp_replace(coalesce(t, ''), '[^0-9A-Za-z]', '', 'g'))
$$;

create or replace function public._hash(t text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(digest(public._norm(t), 'sha256'), 'hex')
$$;

-- 헷갈리는 글자(0 O 1 I)를 뺀 32글자로 무작위 코드
create or replace function public._rand_code(n int) returns text
language plpgsql volatile set search_path = public, extensions as $$
declare
  a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea := gen_random_bytes(n);
  s text := '';
begin
  for i in 0 .. n - 1 loop
    s := s || substr(a, (get_byte(b, i) % 32) + 1, 1);
  end loop;
  return s;
end $$;

create or replace function public._fmt_join(t text) returns text
language sql immutable as $$ select left(t, 3) || '-' || right(t, 3) $$;

create or replace function public._fmt_teacher(t text) returns text
language sql immutable as $$ select substr(t, 1, 4) || '-' || substr(t, 5, 4) || '-' || substr(t, 9, 4) $$;

-- 틀린 횟수 세기 (기기마다)
create or replace function public._throttled(me uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from login_fails where uid = me and n >= 10 and first_at > now() - interval '10 minutes')
$$;

create or replace function public._fail(me uuid) returns void
language sql security definer set search_path = public as $$
  insert into login_fails (uid, n, first_at) values (me, 1, now())
  on conflict (uid) do update
    set n = case when login_fails.first_at < now() - interval '10 minutes' then 1 else login_fails.n + 1 end,
        first_at = case when login_fails.first_at < now() - interval '10 minutes' then now() else login_fails.first_at end
$$;

create or replace function public._ok(me uuid) returns void
language sql security definer set search_path = public as $$
  delete from login_fails where uid = me
$$;

/* ───────────── 이 기기는 누구인가 (보안 규칙에서 쓴다) ───────────── */

create or replace function public.my_class() returns text
language sql stable security definer set search_path = public as $$
  select m.class_code from members m join class_keys k on k.code = m.class_code and k.active
   where m.uid = auth.uid() and m.kind = 'student' and m.created_at > now() - interval '12 hours'
$$;

create or replace function public.my_village() returns uuid
language sql stable security definer set search_path = public as $$
  select m.village_id from members m join class_keys k on k.code = m.class_code and k.active
   where m.uid = auth.uid() and m.kind = 'student' and m.created_at > now() - interval '12 hours'
$$;

create or replace function public.my_name() returns text
language sql stable security definer set search_path = public as $$
  select v.name from members m
    join villages v on v.id = m.village_id
    join class_keys k on k.code = m.class_code and k.active
   where m.uid = auth.uid() and m.kind = 'student' and m.created_at > now() - interval '12 hours'
$$;

create or replace function public.teacher_class() returns text
language sql stable security definer set search_path = public as $$
  select m.class_code from members m join class_keys k on k.code = m.class_code and k.active
   where m.uid = auth.uid() and m.kind = 'teacher' and m.created_at > now() - interval '30 days'
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where uid = auth.uid() and kind = 'admin' and created_at > now() - interval '12 hours')
$$;

-- 관리자 함수: 관리자로 들어온 기기이거나, SQL Editor(로그인 정보 없음 — 앱에서는 이렇게 부를 수 없다)
create or replace function public._admin_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is null or public.is_admin()
$$;

-- 지금 이 기기의 역할 (앱을 열 때 이어서 들어가기용)
create or replace function public.whoami() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'student', (select jsonb_build_object('class', m.class_code, 'name', v.name, 'title', c.title)
                  from members m
                  join villages v on v.id = m.village_id
                  join classes c on c.code = m.class_code
                  join class_keys k on k.code = m.class_code and k.active
                 where m.uid = auth.uid() and m.kind = 'student' and m.created_at > now() - interval '12 hours'),
    'teacher', (select jsonb_build_object('class', m.class_code, 'title', c.title)
                  from members m
                  join classes c on c.code = m.class_code
                  join class_keys k on k.code = m.class_code and k.active
                 where m.uid = auth.uid() and m.kind = 'teacher' and m.created_at > now() - interval '30 days'),
    'admin', public.is_admin()
  )
$$;

/* ───────────── 들어오기 · 나가기 ───────────── */

create or replace function public.student_login(p_join text, p_name text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  k class_keys;
  v villages;
  sk student_keys;
  nm text := btrim(coalesce(p_name, ''));
  f int;
  made boolean := false;
begin
  if me is null then return jsonb_build_object('ok', false, 'why', 'auth'); end if;
  if public._throttled(me) then return jsonb_build_object('ok', false, 'why', 'slow'); end if;

  select * into k from class_keys where join_code = public._norm(p_join) and active;
  if not found then
    perform public._fail(me);
    return jsonb_build_object('ok', false, 'why', 'class');
  end if;
  if nm = '' or char_length(nm) > 12 or nm = '*' or nm ~ '[\r\n]' then
    return jsonb_build_object('ok', false, 'why', 'name');
  end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then
    return jsonb_build_object('ok', false, 'why', 'pinformat');
  end if;

  select * into v from villages where class_code = k.code and name = nm;
  if found then
    select * into sk from student_keys where village_id = v.id for update;
    if not found then
      insert into student_keys (village_id) values (v.id) returning * into sk;
    end if;
    if sk.locked_until is not null and sk.locked_until > now() then
      return jsonb_build_object('ok', false, 'why', 'locked', 'wait', ceil(extract(epoch from sk.locked_until - now())));
    end if;
    if sk.pin_hash is null then
      -- 선생님이 초기화한 계정: 지금 넣은 번호가 새 비밀번호
      update student_keys set pin_hash = crypt(p_pin, gen_salt('bf', 8)), fails = 0, locked_until = null
       where village_id = v.id;
    elsif crypt(p_pin, sk.pin_hash) <> sk.pin_hash then
      f := (case when sk.locked_until is not null then 0 else sk.fails end) + 1;  -- 잠금이 풀렸으면 다시 0부터
      update student_keys
         set fails = case when f >= 5 then 0 else f end,
             locked_until = case when f >= 5 then now() + interval '5 minutes' end
       where village_id = v.id;
      perform public._fail(me);
      if f >= 5 then return jsonb_build_object('ok', false, 'why', 'locked', 'wait', 300); end if;
      return jsonb_build_object('ok', false, 'why', 'pin', 'left', 5 - f);
    elsif sk.fails <> 0 or sk.locked_until is not null then
      update student_keys set fails = 0, locked_until = null where village_id = v.id;
    end if;
  else
    if nm in ('선생님', '관리자') then return jsonb_build_object('ok', false, 'why', 'reserved'); end if;
    if (select count(*) from villages where class_code = k.code) >= 60 then
      return jsonb_build_object('ok', false, 'why', 'full');
    end if;
    insert into villages (class_code, name) values (k.code, nm)
      on conflict (class_code, name) do nothing
      returning * into v;
    if v.id is null then return jsonb_build_object('ok', false, 'why', 'retry'); end if;
    insert into student_keys (village_id, pin_hash) values (v.id, crypt(p_pin, gen_salt('bf', 8)));
    made := true;
  end if;

  insert into members (uid, kind, class_code, village_id) values (me, 'student', k.code, v.id)
    on conflict (uid, kind) do update set class_code = excluded.class_code, village_id = excluded.village_id, created_at = now();
  perform public._ok(me);
  return jsonb_build_object('ok', true, 'class', k.code, 'name', v.name, 'created', made,
                            'title', (select title from classes where code = k.code));
end $$;

create or replace function public.teacher_login(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  k class_keys;
begin
  if me is null then return jsonb_build_object('ok', false, 'why', 'auth'); end if;
  if public._throttled(me) then return jsonb_build_object('ok', false, 'why', 'slow'); end if;
  select * into k from class_keys where teacher_hash = public._hash(p_code) and active;
  if not found then
    perform public._fail(me);
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  insert into members (uid, kind, class_code) values (me, 'teacher', k.code)
    on conflict (uid, kind) do update set class_code = excluded.class_code, village_id = null, created_at = now();
  perform public._ok(me);
  return jsonb_build_object('ok', true, 'class', k.code, 'title', (select title from classes where code = k.code));
end $$;

create or replace function public.admin_login(p_code text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  h text := (select value from app_config where key = 'admin_hash');
begin
  if me is null then return jsonb_build_object('ok', false, 'why', 'auth'); end if;
  if public._throttled(me) then return jsonb_build_object('ok', false, 'why', 'slow'); end if;
  if h is null or crypt(btrim(coalesce(p_code, '')), h) <> h then
    perform public._fail(me);
    return jsonb_build_object('ok', false, 'why', 'code');
  end if;
  insert into members (uid, kind) values (me, 'admin') on conflict (uid, kind) do update set created_at = now();
  perform public._ok(me);
  return jsonb_build_object('ok', true);
end $$;

-- 이 기기에서 학생 / 선생님 / 관리자로 나가기
create or replace function public.logout_role(p_kind text) returns void
language sql security definer set search_path = public as $$
  delete from members where uid = auth.uid() and kind = p_kind
$$;

-- 관리자 코드 정하기 (SQL Editor 에서만. 앱에서는 부를 수 없다)
create or replace function public.admin_set_code(p_code text) returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  if char_length(btrim(coalesce(p_code, ''))) < 12 then
    raise exception '관리자 코드는 12글자 이상으로 정해 주세요';
  end if;
  insert into app_config (key, value) values ('admin_hash', crypt(btrim(p_code), gen_salt('bf', 10)))
    on conflict (key) do update set value = excluded.value;
  delete from members where kind = 'admin';   -- 예전 코드로 들어와 있던 기기는 다시 들어와야 한다
  return '관리자 코드를 정했어요';
end $$;

/* ───────────── 학생이 하는 일 ───────────── */

-- 나에게 온 도토리 지급을 받는다 (한 번만 받게 서버가 표시)
create or replace function public.claim_grants()
returns table (amount int, reason text)
language plpgsql security definer set search_path = public as $$
declare
  c text := public.my_class();
  n text := public.my_name();
begin
  if c is null or n is null then return; end if;
  return query
    update grants g set consumed_by = g.consumed_by || n
     where g.class_code = c
       and g.created_at > now() - interval '7 days'
       and (g.student = '*' or g.student = n)
       and not (n = any (g.consumed_by))
    returning g.amount, g.reason;
end $$;

-- 이름 바꾸기 (마을·기록·지급·미션·레이드 MVP 의 이름을 모두 함께)
create or replace function public._rename(c text, old_name text, new_name text) returns text
language plpgsql security definer set search_path = public as $$
declare
  t text := btrim(coalesce(new_name, ''));
begin
  if t = '' or char_length(t) > 12 or t = '*' or t ~ '[\r\n]' or t = old_name then return 'invalid'; end if;
  if exists (select 1 from villages where class_code = c and name = t) then return 'exists'; end if;
  update villages set name = t where class_code = c and name = old_name;
  if not found then return 'missing'; end if;
  delete from omok_stats o where o.class_code = c and o.student = t;   -- 지워진 옛 계정의 같은 이름 기록이 남아 있으면 비킨다
  delete from tower_stats o where o.class_code = c and o.student = t;
  update omok_stats set student = t where class_code = c and student = old_name;
  update tower_stats set student = t where class_code = c and student = old_name;
  update submissions set student = t where class_code = c and student = old_name;
  update grants set student = t where class_code = c and student = old_name;
  update grants set consumed_by = array_replace(consumed_by, old_name, t) where class_code = c and old_name = any (consumed_by);
  update raid_runs set mvp = t where class_code = c and mvp = old_name;
  update classes set mission = jsonb_set(mission, '{done}',
           (select coalesce(jsonb_agg(case when x.val = old_name then t else x.val end), '[]'::jsonb)
              from jsonb_array_elements_text(mission->'done') as x(val)))
   where code = c and jsonb_typeof(mission->'done') = 'array';
  return 'ok';
end $$;

create or replace function public.rename_self(p_new text) returns text
language plpgsql security definer set search_path = public as $$
declare
  c text := public.my_class();
  vid uuid := public.my_village();
  v villages;
  r text;
  kst timestamp := now() at time zone 'Asia/Seoul';
begin
  if c is null then return 'missing'; end if;
  select * into v from villages where id = vid;
  if btrim(coalesce(p_new, '')) in ('선생님', '관리자') then return 'reserved'; end if;
  if v.name_at is not null and date_trunc('month', v.name_at at time zone 'Asia/Seoul') = date_trunc('month', kst) then
    return 'cooldown';
  end if;
  r := public._rename(c, v.name, p_new);
  if r = 'ok' then update villages set name_at = now() where id = vid; end if;
  return r;
end $$;

/* ───────────── 선생님이 하는 일 ───────────── */

create or replace function public.teacher_info() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('class', k.code, 'title', c.title, 'join', public._fmt_join(k.join_code),
                            'students', (select count(*) from villages v where v.class_code = k.code))
    from class_keys k join classes c on c.code = k.code
   where k.code = public.teacher_class()
$$;

-- 학생용 반 코드 새로 만들기 (새어 나갔을 때). 이미 들어와 있는 학생은 그대로, 새로 들어올 때만 새 코드.
create or replace function public.teacher_new_join_code() returns text
language plpgsql security definer set search_path = public as $$
declare
  c text := public.teacher_class();
  j text;
begin
  if c is null then raise exception 'not allowed' using errcode = '42501'; end if;
  loop
    j := public._rand_code(6);
    exit when not exists (select 1 from class_keys where join_code = j);
  end loop;
  update class_keys set join_code = j where code = c;
  return public._fmt_join(j);
end $$;

create or replace function public.teacher_rename_student(p_old text, p_new text) returns text
language plpgsql security definer set search_path = public as $$
declare c text := public.teacher_class();
begin
  if c is null then return 'missing'; end if;
  return public._rename(c, p_old, p_new);
end $$;

-- 학생 계정 지우기: 마을과 그 학생의 기록 모두 (되돌릴 수 없음 — 매일 백업에서만)
create or replace function public.teacher_delete_student(p_name text) returns boolean
language plpgsql security definer set search_path = public as $$
declare c text := public.teacher_class();
begin
  if c is null then return false; end if;
  delete from villages where class_code = c and name = p_name;   -- 비밀번호·로그인 기기도 함께 지워진다
  if not found then return false; end if;
  delete from omok_stats where class_code = c and student = p_name;
  delete from tower_stats where class_code = c and student = p_name;
  delete from submissions where class_code = c and student = p_name;
  delete from grants where class_code = c and student = p_name;
  update grants set consumed_by = array_remove(consumed_by, p_name) where class_code = c and p_name = any (consumed_by);
  update classes set mission = jsonb_set(mission, '{done}',
           (select coalesce(jsonb_agg(x.val), '[]'::jsonb) from jsonb_array_elements_text(mission->'done') as x(val) where x.val <> p_name))
   where code = c and jsonb_typeof(mission->'done') = 'array';
  return true;
end $$;

-- 학생 비밀번호 초기화: 다음에 넣는 번호가 새 비밀번호. 그 학생으로 들어와 있던 기기는 모두 나가진다.
create or replace function public.teacher_reset_pin(p_name text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  c text := public.teacher_class();
  vid uuid;
begin
  if c is null then return false; end if;
  select id into vid from villages where class_code = c and name = p_name;
  if vid is null then return false; end if;
  insert into student_keys (village_id) values (vid)
    on conflict (village_id) do update set pin_hash = null, fails = 0, locked_until = null;
  delete from members where village_id = vid and kind = 'student';
  return true;
end $$;

/* ───────────── 관리자가 하는 일 ───────────── */

-- 새 반 만들기 → 학생용 반 코드와 선생님 코드 (선생님 코드는 이때 한 번만 보인다)
create or replace function public.admin_create_class(p_title text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c text;
  j text;
  t text;
begin
  if not public._admin_ok() then raise exception 'not allowed' using errcode = '42501'; end if;
  loop
    c := 'c' || lower(public._rand_code(7));
    exit when not exists (select 1 from classes where code = c);
  end loop;
  loop
    j := public._rand_code(6);
    exit when not exists (select 1 from class_keys where join_code = j);
  end loop;
  t := public._rand_code(12);
  insert into classes (code, title) values (c, left(btrim(coalesce(p_title, '')), 40));
  insert into class_keys (code, join_code, teacher_hash) values (c, j, public._hash(t));
  return jsonb_build_object('class', c, 'title', left(btrim(coalesce(p_title, '')), 40),
                            'join', public._fmt_join(j), 'teacher', public._fmt_teacher(t));
end $$;

create or replace function public.admin_list_classes()
returns table (code text, title text, join_code text, active boolean, students bigint, last_seen timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public._admin_ok() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select c.code, c.title, public._fmt_join(k.join_code), k.active,
           (select count(*) from villages v where v.class_code = c.code),
           (select max(v.last_seen) from villages v where v.class_code = c.code),
           k.created_at
      from classes c join class_keys k on k.code = c.code
     order by k.created_at;
end $$;

-- 코드 다시 발급: p_what = 'join'(학생용 반 코드) | 'teacher'(선생님 코드 — 이전 선생님 기기는 모두 나가진다)
create or replace function public.admin_reissue(p_class text, p_what text) returns text
language plpgsql security definer set search_path = public as $$
declare
  j text;
  t text;
begin
  if not public._admin_ok() then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from class_keys where code = p_class) then return null; end if;
  if p_what = 'join' then
    loop
      j := public._rand_code(6);
      exit when not exists (select 1 from class_keys where join_code = j);
    end loop;
    update class_keys set join_code = j where code = p_class;
    return public._fmt_join(j);
  elsif p_what = 'teacher' then
    t := public._rand_code(12);
    update class_keys set teacher_hash = public._hash(t) where code = p_class;
    delete from members where class_code = p_class and kind = 'teacher';
    return public._fmt_teacher(t);
  end if;
  return null;
end $$;

create or replace function public.admin_set_active(p_class text, p_active boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public._admin_ok() then raise exception 'not allowed' using errcode = '42501'; end if;
  update class_keys set active = p_active where code = p_class;
  return found;
end $$;

create or replace function public.admin_set_title(p_class text, p_title text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public._admin_ok() then raise exception 'not allowed' using errcode = '42501'; end if;
  update classes set title = left(btrim(coalesce(p_title, '')), 40) where code = p_class;
  return found;
end $$;

/* ───────────── 서버 시각 · 학급 레이드 ───────────── */

create or replace function public.server_now() returns double precision
language sql stable as $$ select extract(epoch from now()) * 1000 $$;

create or replace function public._raid_check(p_class text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if p_class is null or (p_class is distinct from public.my_class() and p_class is distinct from public.teacher_class()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $$;

create or replace function public.raid_status(p_class text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  kst timestamp := (now() at time zone 'Asia/Seoul');
  is_day boolean := extract(dow from kst) in (3, 5);
  in_time boolean := extract(hour from kst) >= 8 and extract(hour from kst) < 14;
  practice boolean;
  wk text;
  r raid_runs;
  lm record;
begin
  perform public._raid_check(p_class);
  practice := coalesce((select (control->>'raidPractice')::boolean from classes where code = p_class), false);
  wk := case when practice and not (is_day and in_time) then 'P-' || kst::date::text else kst::date::text end;
  select * into r from raid_runs where class_code = p_class and week = wk;
  select week, mvp into lm from raid_runs
   where class_code = p_class and week not like 'P-%' and week < kst::date::text and mvp <> ''
   order by week desc limit 1;
  return jsonb_build_object(
    'open', (is_day and in_time) or practice,
    'practice', practice and not (is_day and in_time),
    'tries', coalesce(r.tries, 0),
    'left', greatest(0, 3 - coalesce(r.tries, 0)),
    'cleared', coalesce(r.cleared, false),
    'best', coalesce(r.best_phase, 0),
    'week', wk,
    'mvp', coalesce(r.mvp, ''),
    'last_mvp', coalesce(lm.mvp, ''),
    'last_week', coalesce(lm.week, '')
  );
end $$;

create or replace function public.raid_begin(p_class text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  st jsonb := public.raid_status(p_class);
  wk text := st->>'week';
  t int;
begin
  if not (st->>'open')::boolean then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  if (st->>'cleared')::boolean then return jsonb_build_object('ok', false, 'why', 'cleared'); end if;
  insert into raid_runs (class_code, week) values (p_class, wk) on conflict do nothing;
  update raid_runs set tries = tries + 1, updated_at = now()
   where class_code = p_class and week = wk and tries < 3 and cleared = false
  returning tries into t;
  if t is null then return jsonb_build_object('ok', false, 'why', 'limit'); end if;
  return jsonb_build_object('ok', true, 'tries', t, 'week', wk);
end $$;

create or replace function public.raid_finish(p_class text, p_won boolean, p_phase int, p_mvp text, p_mvp_dmg int) returns void
language plpgsql security definer set search_path = public as $$
declare
  st jsonb := public.raid_status(p_class);
begin
  update raid_runs
     set cleared = cleared or p_won,
         best_phase = greatest(best_phase, least(4, greatest(0, p_phase))),
         mvp = case when p_won and coalesce(p_mvp, '') <> '' then left(p_mvp, 12) else mvp end,
         mvp_dmg = case when p_won and coalesce(p_mvp, '') <> '' then greatest(0, p_mvp_dmg) else mvp_dmg end,
         updated_at = now()
   where class_code = p_class and week = st->>'week';
end $$;

/* ───────────── 보안 규칙 (RLS) ───────────── */

-- 반 설정: 같은 반 학생·선생님이 읽고, 그 반 선생님만 고친다
drop policy if exists "classes read" on public.classes;
drop policy if exists "classes teacher write" on public.classes;
create policy "classes read" on public.classes for select to authenticated
  using (code = (select public.my_class()) or code = (select public.teacher_class()));
create policy "classes teacher write" on public.classes for update to authenticated
  using (code = (select public.teacher_class())) with check (code = (select public.teacher_class()));

-- 마을: 같은 반이 읽고, 자기 마을만 고친다
drop policy if exists "villages read" on public.villages;
drop policy if exists "villages own write" on public.villages;
create policy "villages read" on public.villages for select to authenticated
  using (class_code = (select public.my_class()) or class_code = (select public.teacher_class()));
create policy "villages own write" on public.villages for update to authenticated
  using (id = (select public.my_village())) with check (id = (select public.my_village()));

-- 내 역할 줄만 보인다
drop policy if exists "members own" on public.members;
create policy "members own" on public.members for select to authenticated using (uid = auth.uid());

-- 도토리 지급: 같은 반이 읽고, 그 반 선생님만 보낸다 (받기는 claim_grants 함수)
drop policy if exists "grants read" on public.grants;
drop policy if exists "grants teacher add" on public.grants;
create policy "grants read" on public.grants for select to authenticated
  using (class_code = (select public.my_class()) or class_code = (select public.teacher_class()));
create policy "grants teacher add" on public.grants for insert to authenticated
  with check (class_code = (select public.teacher_class()));

-- 학습지: 같은 반이 읽고, 선생님만 올리고 지운다
drop policy if exists "worksheets read" on public.worksheets;
drop policy if exists "worksheets teacher add" on public.worksheets;
drop policy if exists "worksheets teacher del" on public.worksheets;
create policy "worksheets read" on public.worksheets for select to authenticated
  using (class_code = (select public.my_class()) or class_code = (select public.teacher_class()));
create policy "worksheets teacher add" on public.worksheets for insert to authenticated
  with check (class_code = (select public.teacher_class()));
create policy "worksheets teacher del" on public.worksheets for delete to authenticated
  using (class_code = (select public.teacher_class()));

-- 제출물: 학생은 자기 것만, 선생님은 자기 반 것을 본다
drop policy if exists "submissions read" on public.submissions;
drop policy if exists "submissions own add" on public.submissions;
drop policy if exists "submissions own edit" on public.submissions;
create policy "submissions read" on public.submissions for select to authenticated
  using ((class_code = (select public.my_class()) and student = (select public.my_name()))
         or class_code = (select public.teacher_class()));
create policy "submissions own add" on public.submissions for insert to authenticated
  with check (class_code = (select public.my_class()) and student = (select public.my_name())
              and exists (select 1 from public.worksheets w where w.id = worksheet_id and w.class_code = (select public.my_class())));
create policy "submissions own edit" on public.submissions for update to authenticated
  using (class_code = (select public.my_class()) and student = (select public.my_name()))
  with check (class_code = (select public.my_class()) and student = (select public.my_name()));

-- 오목 · 탑: 같은 반이 읽고, 자기 줄만 쓴다
drop policy if exists "omok read" on public.omok_stats;
drop policy if exists "omok own add" on public.omok_stats;
drop policy if exists "omok own edit" on public.omok_stats;
create policy "omok read" on public.omok_stats for select to authenticated
  using (class_code = (select public.my_class()) or class_code = (select public.teacher_class()));
create policy "omok own add" on public.omok_stats for insert to authenticated
  with check (class_code = (select public.my_class()) and student = (select public.my_name()));
create policy "omok own edit" on public.omok_stats for update to authenticated
  using (class_code = (select public.my_class()) and student = (select public.my_name()))
  with check (class_code = (select public.my_class()) and student = (select public.my_name()));

drop policy if exists "tower read" on public.tower_stats;
drop policy if exists "tower own add" on public.tower_stats;
drop policy if exists "tower own edit" on public.tower_stats;
create policy "tower read" on public.tower_stats for select to authenticated
  using (class_code = (select public.my_class()) or class_code = (select public.teacher_class()));
create policy "tower own add" on public.tower_stats for insert to authenticated
  with check (class_code = (select public.my_class()) and student = (select public.my_name()));
create policy "tower own edit" on public.tower_stats for update to authenticated
  using (class_code = (select public.my_class()) and student = (select public.my_name()))
  with check (class_code = (select public.my_class()) and student = (select public.my_name()));

/* ───────────── 권한 (어떤 칸을 누가) ───────────── */

-- 로그인 안 한 접속(anon)은 표를 하나도 못 쓴다
revoke all on public.classes, public.class_keys, public.villages, public.student_keys, public.members,
              public.login_fails, public.app_config, public.grants, public.worksheets, public.submissions,
              public.omok_stats, public.tower_stats, public.raid_runs, public.backup_rows
  from anon, authenticated;

grant select on public.classes to authenticated;
grant update (homework, arcade_enabled, mission, questions, lunch, control, updated_at) on public.classes to authenticated;
grant select on public.villages to authenticated;
grant update (coins, items, quiz_correct, quiz_wrong, last_seen, updated_at) on public.villages to authenticated;
grant select on public.members to authenticated;
grant select, insert on public.grants to authenticated;
grant select, insert, delete on public.worksheets to authenticated;
grant select, insert, update on public.submissions to authenticated;
grant select, insert, update on public.omok_stats to authenticated;
grant select, insert, update on public.tower_stats to authenticated;

-- 함수: 기본으로 모두 막고, 앱이 부르는 것만 연다
revoke execute on function
  public.villages_bump_rev(), public._norm(text), public._hash(text), public._rand_code(int),
  public._fmt_join(text), public._fmt_teacher(text), public._throttled(uuid), public._fail(uuid), public._ok(uuid),
  public.my_class(), public.my_village(), public.my_name(), public.teacher_class(), public.is_admin(), public._admin_ok(),
  public.whoami(), public.student_login(text, text, text), public.teacher_login(text), public.admin_login(text),
  public.logout_role(text), public.admin_set_code(text), public.claim_grants(), public._rename(text, text, text),
  public.rename_self(text), public.teacher_info(), public.teacher_new_join_code(), public.teacher_rename_student(text, text),
  public.teacher_delete_student(text), public.teacher_reset_pin(text), public.admin_create_class(text),
  public.admin_list_classes(), public.admin_reissue(text, text), public.admin_set_active(text, boolean),
  public.admin_set_title(text, text), public.server_now(), public._raid_check(text), public.raid_status(text),
  public.raid_begin(text), public.raid_finish(text, boolean, int, text, int)
  from public, anon, authenticated;

grant execute on function
  public.my_class(), public.my_village(), public.my_name(), public.teacher_class(), public.is_admin(),
  public.whoami(), public.student_login(text, text, text), public.teacher_login(text), public.admin_login(text),
  public.logout_role(text), public.claim_grants(), public.rename_self(text),
  public.teacher_info(), public.teacher_new_join_code(), public.teacher_rename_student(text, text),
  public.teacher_delete_student(text), public.teacher_reset_pin(text),
  public.admin_create_class(text), public.admin_list_classes(), public.admin_reissue(text, text),
  public.admin_set_active(text, boolean), public.admin_set_title(text, text),
  public.server_now(), public.raid_status(text), public.raid_begin(text), public.raid_finish(text, boolean, int, text, int)
  to authenticated;
grant execute on function public.server_now() to anon;

/* ───────────── 학습지 PDF 보관함 ───────────── */
-- 파일 이름이 무작위(UUID)라 주소를 아는 사람만 열 수 있다. 올리기·지우기는 선생님만.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('worksheets', 'worksheets', true, 10485760, array['application/pdf'])
on conflict (id) do update set public = true, file_size_limit = 10485760, allowed_mime_types = array['application/pdf'];

drop policy if exists "worksheets read" on storage.objects;
drop policy if exists "worksheets insert" on storage.objects;
drop policy if exists "worksheets delete" on storage.objects;
drop policy if exists "dotori pdf teacher read" on storage.objects;
drop policy if exists "dotori pdf teacher add" on storage.objects;
drop policy if exists "dotori pdf teacher del" on storage.objects;
create policy "dotori pdf teacher read" on storage.objects for select to authenticated
  using (bucket_id = 'worksheets' and (select public.teacher_class()) is not null);
create policy "dotori pdf teacher add" on storage.objects for insert to authenticated
  with check (bucket_id = 'worksheets' and (select public.teacher_class()) is not null);
create policy "dotori pdf teacher del" on storage.objects for delete to authenticated
  using (bucket_id = 'worksheets' and (select public.teacher_class()) is not null);

/* ───────────── 실시간 방 (같은 반만) ───────────── */
-- 방 이름: plaza:<반>:<번호> · island:<반>:<주인> · boss:<반>:<번호> · def:<반>:<번호> · raid:<반>
-- 앱은 { private: true } 로 연다. 이 규칙에 맞지 않으면 서버가 들여보내지 않는다.

drop policy if exists "dotori rooms read" on realtime.messages;
drop policy if exists "dotori rooms send" on realtime.messages;
create policy "dotori rooms read" on realtime.messages for select to authenticated
  using (split_part((select realtime.topic()), ':', 1) in ('plaza', 'island', 'boss', 'def', 'raid')
         and split_part((select realtime.topic()), ':', 2) = (select public.my_class()));
create policy "dotori rooms send" on realtime.messages for insert to authenticated
  with check (split_part((select realtime.topic()), ':', 1) in ('plaza', 'island', 'boss', 'def', 'raid')
              and split_part((select realtime.topic()), ':', 2) = (select public.my_class()));

/* ───────────── 매일 백업 (서버 안 비공개 표, 14일) ───────────── */

create or replace function public.dotori_backup() returns int
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Seoul')::date;
  n int := 0;
  c int;
begin
  insert into backup_rows (snap_date, tbl, key, data)
    select today, 'villages', v.class_code || '|' || v.name, to_jsonb(v) from villages v on conflict do nothing;
  get diagnostics c = row_count; n := n + c;
  insert into backup_rows (snap_date, tbl, key, data)
    select today, 'student_keys', s.village_id::text, to_jsonb(s) from student_keys s on conflict do nothing;
  get diagnostics c = row_count; n := n + c;
  insert into backup_rows (snap_date, tbl, key, data)
    select today, 'classes', k.code, to_jsonb(k) from classes k on conflict do nothing;
  get diagnostics c = row_count; n := n + c;
  insert into backup_rows (snap_date, tbl, key, data)
    select today, 'grants', g.id::text, to_jsonb(g) from grants g on conflict do nothing;
  get diagnostics c = row_count; n := n + c;
  insert into backup_rows (snap_date, tbl, key, data)
    select today, 'omok_stats', o.class_code || '|' || o.student || '|' || o.week, to_jsonb(o) from omok_stats o on conflict do nothing;
  get diagnostics c = row_count; n := n + c;
  insert into backup_rows (snap_date, tbl, key, data)
    select today, 'tower_stats', t.class_code || '|' || t.student, to_jsonb(t) from tower_stats t on conflict do nothing;
  get diagnostics c = row_count; n := n + c;
  delete from backup_rows where snap_date < today - 14;
  return n;
end $$;

-- 되돌리기 (SQL Editor 에서만): 그날 백업의 도토리·마을로. 비밀번호는 건드리지 않는다.
--  한 학생:  select public.dotori_restore_village('2026-12-08', '반이름표', '학생이름');
--  반 전체:  select public.dotori_restore_class('2026-12-08', '반이름표');
create or replace function public.dotori_restore_village(p_date date, p_class text, p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare d jsonb;
begin
  select data into d from backup_rows where snap_date = p_date and tbl = 'villages' and key = p_class || '|' || p_name;
  if d is null then return '그 날짜에 이 학생의 백업이 없어요 (반 이름표·이름·날짜를 확인해 주세요)'; end if;
  update villages set coins = (d->>'coins')::int, items = d->'items', updated_at = now()
   where class_code = p_class and name = p_name;
  if not found then return '지금 이 학생의 마을이 없어요 (이름이 바뀌었거나 지워졌어요)'; end if;
  return p_name || ' 마을을 ' || p_date || ' 상태로 되돌렸어요';
end $$;

create or replace function public.dotori_restore_class(p_date date, p_class text) returns text
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with b as (
    select (data->>'name') as name, (data->>'coins')::int as coins, data->'items' as items
      from backup_rows where snap_date = p_date and tbl = 'villages' and data->>'class_code' = p_class
  )
  update villages v set coins = b.coins, items = b.items, updated_at = now()
    from b where v.class_code = p_class and v.name = b.name;
  get diagnostics n = row_count;
  return n || '명의 마을을 ' || p_date || ' 상태로 되돌렸어요';
end $$;

revoke execute on function public.dotori_backup(), public.dotori_restore_village(date, text, text),
  public.dotori_restore_class(date, text) from public, anon, authenticated;

-- 매일 새벽 4시(한국) 자동 백업. pg_cron 을 켤 수 없는 프로젝트면 건너뛴다.
do $$
begin
  begin
    execute 'create extension if not exists pg_cron with schema pg_catalog';
    if exists (select 1 from cron.job where jobname = 'dotori-backup') then
      perform cron.unschedule('dotori-backup');
    end if;
    perform cron.schedule('dotori-backup', '0 19 * * *', 'select public.dotori_backup()');
  exception when others then
    raise notice '자동 백업 예약을 건너뛰었어요: %', sqlerrm;
  end;
end $$;

notify pgrst, 'reload schema';


/* 5) 지금 있는 반마다 코드 만들기 — '5-1' 만 열고 나머지는 멈춘다 */
create temp table _new_keys (반 text, 학생수 int, 열림 boolean, 학생용_반코드 text, 선생님코드 text);
do $$
declare
  c record;
  j text;
  t text;
begin
  for c in select code from public.classes where code not in (select code from public.class_keys) loop
    loop
      j := public._rand_code(6);
      exit when not exists (select 1 from public.class_keys where join_code = j);
    end loop;
    t := public._rand_code(12);
    insert into public.class_keys (code, join_code, teacher_hash, active) values (c.code, j, public._hash(t), c.code = '5-1');
    insert into _new_keys values (c.code, (select count(*) from public.villages v where v.class_code = c.code), c.code = '5-1',
                                  public._fmt_join(j), case when c.code = '5-1' then public._fmt_teacher(t) else '(멈춤 — 필요하면 관리자 화면에서 새로 발급)' end);
  end loop;
end $$;

commit;

-- 결과: 5-1 줄의 두 코드를 꼭 적어 두세요 (선생님 코드는 다시 볼 수 없어요 — 잃어버리면 관리자 화면에서 새로 발급)
select * from _new_keys order by 열림 desc, 학생수 desc;
