-- ============================================================
-- 회원 탈퇴와 학년도 종료 삭제
--
-- 약관 제19조(탈퇴)·제21조(학년도 종료 삭제)와 처리방침 제4조에 적어 둔
-- 약속을 실제로 지킬 수 있게 한다.
--
--   delete_my_account()  본인 계정을 지운다.
--                        교사면 학급과 학급 데이터 전체, 소속 학생 계정까지 함께 지운다.
--                        학생이면 본인 계정과 본인 기록만 지운다(명단 줄은 교사 것이라 남는다).
--   end_school_year()    교사가 학급과 학급 데이터 전체, 소속 학생 계정을 지운다.
--                        교사 계정은 남아 새 학년도 학급을 다시 만들 수 있다.
--
-- 계정(auth.users)을 지우면 profiles 가 연쇄로 지워지고, 거기에 딸린
-- 학급·명단·공지·과제·당번·시간표·출결·내 할일·알림 읽음이 모두 따라 지워진다.
-- 되돌릴 수 없다.
--
-- 적용: Supabase 대시보드 → SQL Editor 에 붙여넣고 실행
-- ============================================================

-- 학급 하나와 그 학급 학생들의 계정을 지운다. 위 두 함수가 함께 쓰는 내부 함수라
-- 밖에서는 부를 수 없게 막아 둔다.
create or replace function public.purge_classroom(p_classroom uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- 학생 계정을 먼저 지운다. 학급을 먼저 지우면 누가 이 학급 학생이었는지 알 수 없다.
  delete from auth.users u
  where u.id in (
    select m.student_id from classroom_members m where m.classroom_id = p_classroom
  );

  delete from classrooms where id = p_classroom;
end;
$$;

revoke execute on function public.purge_classroom(uuid) from anon, authenticated, public;

create or replace function public.end_school_year()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_classroom uuid;
begin
  select id into v_classroom from classrooms where teacher_id = auth.uid();
  if v_classroom is null then
    raise exception '삭제할 학급이 없어요';
  end if;

  perform purge_classroom(v_classroom);
end;
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_classroom uuid;
begin
  if v_uid is null then
    raise exception '로그인이 필요해요';
  end if;

  -- 교사라면 학급부터 정리한다
  select id into v_classroom from classrooms where teacher_id = v_uid;
  if v_classroom is not null then
    perform purge_classroom(v_classroom);
  end if;

  delete from auth.users where id = v_uid;
end;
$$;

revoke execute on function public.end_school_year() from anon, public;
revoke execute on function public.delete_my_account() from anon, public;
grant execute on function public.end_school_year() to authenticated;
grant execute on function public.delete_my_account() to authenticated;
