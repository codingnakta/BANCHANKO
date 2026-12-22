-- ============================================================
-- 가정통신문 유형, 챗봇 대화 기록, 보관 기한이 지난 기록 파기
--
--  1. posts.type 에 'newsletter'(가정통신문) 추가
--  2. chat_messages — 챗봇과 주고받은 말을 계정에 남긴다 (처리방침 제10조 5항)
--  3. purge_expired_records() 와 매일 도는 정기 작업
--       - 챗봇 대화: 생성 6개월 뒤 파기
--       - 알림 읽음: 글이 올라온 지 90일이 지나면 파기
--         (알림 목록도 최근 90일 글만 보여준다)
--
-- 적용: Supabase 대시보드 → SQL Editor 에 붙여넣고 실행
-- ============================================================

-- ── 1. 가정통신문 ───────────────────────────────────────────
alter table public.posts drop constraint if exists posts_type_check;
alter table public.posts
  add constraint posts_type_check
  check (type in ('notice', 'newsletter', 'assignment', 'event'));

-- ── 2. 챗봇 대화 기록 ───────────────────────────────────────
create table if not exists public.chat_messages (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  role       text not null check (role in ('user', 'assistant')),
  text       text not null,
  -- 답변에만: answered / no_evidence 등 화면 표시용 상태, 참고한 출처, 마스코트
  status     text,
  sources    jsonb not null default '[]'::jsonb,
  mascot     text,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_user_idx
  on public.chat_messages (user_id, created_at desc);

comment on table public.chat_messages is
  '챗봇 질문·답변 기록. 본인만 읽고 쓰고 지운다. 생성 6개월 뒤 자동 파기된다.';

-- 본인 것만. 교사도 학생의 대화는 볼 수 없다. 고치는 것은 허용하지 않는다.
alter table public.chat_messages enable row level security;

drop policy if exists chat_messages_select_own on public.chat_messages;
create policy chat_messages_select_own on public.chat_messages
  for select using (user_id = auth.uid());

drop policy if exists chat_messages_insert_own on public.chat_messages;
create policy chat_messages_insert_own on public.chat_messages
  for insert with check (user_id = auth.uid());

drop policy if exists chat_messages_delete_own on public.chat_messages;
create policy chat_messages_delete_own on public.chat_messages
  for delete using (user_id = auth.uid());

-- ── 3. 보관 기한이 지난 기록 파기 ───────────────────────────
create or replace function public.purge_expired_records()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from chat_messages
  where created_at < now() - interval '6 months';

  -- 읽은 시각이 아니라 글이 올라온 시각으로 센다. 읽은 시각으로 지우면
  -- 오래전에 읽은 글이 다시 '안 읽음'으로 돌아온다.
  delete from notification_reads r
  using posts p
  where p.id = r.post_id
    and p.created_at < now() - interval '90 days';
end;
$$;

revoke execute on function public.purge_expired_records() from anon, authenticated, public;

-- 매일 새벽 3시(한국 시각, UTC 18시)에 한 번 돈다.
create extension if not exists pg_cron;

select cron.schedule(
  'banchanko-purge-expired',
  '0 18 * * *',
  $$select public.purge_expired_records()$$
);
