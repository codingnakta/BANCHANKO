-- ============================================================
-- 프로젝트 정지 방지용 심박
--
-- Supabase 무료 요금제는 일주일 동안 요청이 없으면 프로젝트를 일시 정지한다.
-- .github/workflows/keepalive.yml 이 하루 두 번 keepalive() 를 불러
-- 한 줄짜리 표의 시각만 고쳐 쓴다. 줄이 늘지 않고 화면에는 보이지 않는다.
-- ============================================================

create table if not exists public.keepalive (
  id        smallint primary key default 1 check (id = 1),
  pinged_at timestamptz not null default now(),
  pings     bigint not null default 0
);

-- 정책을 두지 않는다 — API 로는 아무도 읽거나 쓸 수 없고 아래 함수로만 고친다.
alter table public.keepalive enable row level security;

create or replace function public.keepalive()
returns timestamptz
language sql
security definer
set search_path = public
as $$
  insert into keepalive (id, pinged_at, pings) values (1, now(), 1)
  on conflict (id) do update set pinged_at = now(), pings = keepalive.pings + 1
  returning pinged_at;
$$;

-- 로그인 없이 부를 수 있어야 한다 (바깥의 예약 작업이 부른다)
revoke execute on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
