-- ============================================================
-- 체험 계정 보호
--
-- 로그인 화면의 '둘러보기'는 누구나 누를 수 있다. 그렇게 들어온 사람이
-- 회원 탈퇴나 학년도 종료를 눌러 체험 학급을 통째로 지우지 못하게 막는다.
-- SQL Editor 에서 직접 지우는 것(seed-demo.sql 재실행)은 로그인한 사용자가
-- 없으므로 그대로 된다.
-- ============================================================

create or replace function public.protect_demo_accounts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.email like '%@demo.invalid' and auth.uid() is not null then
    raise exception '체험 계정은 지울 수 없어요.';
  end if;
  return old;
end;
$$;

revoke execute on function public.protect_demo_accounts() from anon, authenticated, public;

drop trigger if exists protect_demo_accounts on auth.users;
create trigger protect_demo_accounts
  before delete on auth.users
  for each row execute function public.protect_demo_accounts();
