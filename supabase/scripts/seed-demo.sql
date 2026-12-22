-- ============================================================
-- 체험용 계정과 더미 데이터 (미림마이스터고 2학년 3반)
--
--   선생님  teacher@demo.invalid   한서윤
--   학생    student@demo.invalid   김도윤 (7번, 학급 서기)
--
-- 두 계정은 이메일·비밀번호로 로그인한다(구글 계정이 아니다).
-- 같은 반 친구 5명은 출결을 채우려고 만든 계정이라 로그인할 수 없고,
-- 나머지 학생은 명단에만 있다. 이름·연락처는 모두 지어낸 것이다.
--
-- 비밀번호는 로그인 화면의 둘러보기 버튼이 쓰는 공개 값이다 (LoginPage.tsx 의 DEMO_PASSWORD 와 같아야 한다).
-- 쓰는 법: Supabase SQL Editor 에서 실행.
-- 다시 실행하면 체험 계정과 그 학급을 지우고 새로 만든다. 다른 계정은 건드리지 않는다.
-- 이 파일은 마이그레이션이 아니다.
-- ============================================================

do $$
declare
  pw       text := 'mirim-10e4c684';
  today    date := (now() at time zone 'Asia/Seoul')::date;
  t        uuid := gen_random_uuid();
  s        uuid := gen_random_uuid();
  c        uuid;
  mates    uuid[] := '{}';
  m        uuid;
  d        date;
  i        int;
  p_pin    uuid;
  p_read1  uuid;
  p_read2  uuid;
  names    text[] := array['강하린','고은채','김도윤','김서아','남지호','문채원','박시우','배유나','서준혁','송다인',
                           '신예준','오지안','유하준','윤소율','이건우','이수아','임태윤','장서현','정우진','최나은'];
  roles    text[] := array['학급 회장','학급 부회장','학급 서기','칠판 담당','분리수거','우유 당번','환기 담당','게시판 담당','체육부장','도서 담당',
                           '에너지 지킴이','출석부 담당','급식 도우미','화분 담당','기자재 담당','학습부장','우산 정리','미화부장','안전 도우미','알림장 담당'];
  -- 계정까지 만드는 학생의 번호 (3번 김도윤이 체험 학생)
  member_nos int[] := array[1, 3, 5, 8, 12, 16];
begin
  -- 이전 체험 데이터 지우기 (학급·글·출결은 계정을 지우면 함께 지워진다)
  delete from auth.users where email like '%@demo.invalid';

  -- ── 계정 ──────────────────────────────────────────────────
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change, email_change_token_new)
  values
    ('00000000-0000-0000-0000-000000000000', t, 'authenticated', 'authenticated', 'teacher@demo.invalid',
     crypt(pw, gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"한서윤"}',
     now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', s, 'authenticated', 'authenticated', 'student@demo.invalid',
     crypt(pw, gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"김도윤"}',
     now(), now(), '', '', '', '');

  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values
    (gen_random_uuid(), t, t::text, 'email', jsonb_build_object('sub', t::text, 'email', 'teacher@demo.invalid'), now(), now(), now()),
    (gen_random_uuid(), s, s::text, 'email', jsonb_build_object('sub', s::text, 'email', 'student@demo.invalid'), now(), now(), now());

  update profiles set role = 'teacher' where id = t;
  update profiles set role = 'student' where id = s;

  -- ── 학급 ──────────────────────────────────────────────────
  insert into classrooms (teacher_id, name, school_name, office_code, school_code, school_level, grade, class_no,
                          timetable_published, rules)
  values (t, '2학년 3반', '미림마이스터고등학교', 'B10', '7011569', 'high', 2, 3, true,
          array['수업 시작 전 노트북은 충전해서 자리에 두기',
                '실습실에서는 음식물 먹지 않기',
                '휴대폰은 조회 때 보관함에 넣고 종례 때 찾아가기',
                '과제는 마감 전날 밤 11시까지 깃허브에 올리기',
                '친구 코드를 볼 때는 먼저 물어보기'])
  returning id into c;

  -- ── 명단 20명, 그중 6명은 계정까지 ───────────────────────
  for i in 1..20 loop
    m := null;
    if i = 3 then
      m := s;
    elsif i = any (member_nos) then
      m := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data,
                              raw_user_meta_data, created_at, updated_at,
                              confirmation_token, recovery_token, email_change, email_change_token_new)
      values ('00000000-0000-0000-0000-000000000000', m, 'authenticated', 'authenticated',
              format('mate%s@demo.invalid', i), now(), '{"provider":"email","providers":["email"]}',
              jsonb_build_object('full_name', names[i]), now(), now(), '', '', '', '');
      update profiles set role = 'student' where id = m;
      mates := mates || m;
    end if;

    insert into classroom_roster (classroom_id, email, student_no, student_name, phone, parent_phone,
                                  class_role, claimed_by, claimed_at)
    values (c,
            case when i = 3 then 'student@demo.invalid' else format('mate%s@demo.invalid', i) end,
            i::text, names[i],
            format('010-0000-%s', lpad((1000 + i)::text, 4, '0')),
            format('010-0000-%s', lpad((2000 + i)::text, 4, '0')),
            roles[i], m, case when m is not null then now() end);

    if m is not null then
      insert into classroom_members (classroom_id, student_id) values (c, m);
    end if;
  end loop;

  -- ── 시간표 (월~금, 7교시) ────────────────────────────────
  insert into timetable_entries (classroom_id, weekday, period, subject)
  select c, wd, pd, subj
  from (values
    (1, array['국어','수학','자료구조','자료구조','영어','한국사','창체']),
    (2, array['웹프로그래밍','웹프로그래밍','수학','국어','체육','데이터베이스','데이터베이스']),
    (3, array['영어','자료구조','자료구조','수학','UI/UX 디자인','UI/UX 디자인','동아리']),
    (4, array['데이터베이스','국어','웹프로그래밍','웹프로그래밍','한국사','체육','진로']),
    (5, array['수학','영어','프로젝트 실습','프로젝트 실습','프로젝트 실습','국어','자율'])
  ) as week (wd, subjects),
  unnest(subjects) with ordinality as u (subj, pd);

  -- ── 청소 당번 ────────────────────────────────────────────
  insert into duties (classroom_id, weekday, student_names, task, sort_order)
  select c, wd, who, task, ord
  from (values
    (1, '강하린, 고은채', '교실 쓸기', 0), (1, '김도윤, 김서아', '분리수거', 1),
    (2, '김도윤, 남지호', '교실 쓸기', 0), (2, '문채원, 박시우', '칠판·교탁', 1),
    (3, '배유나, 서준혁', '교실 쓸기', 0), (3, '송다인, 신예준', '복도', 1),
    (4, '오지안, 유하준', '교실 쓸기', 0), (4, '윤소율, 이건우', '분리수거', 1),
    (5, '이수아, 임태윤', '교실 쓸기', 0), (5, '장서현, 정우진, 최나은', '실습실 정리', 1)
  ) as v (wd, who, task, ord);

  -- ── 공지·가정통신문·과제 ─────────────────────────────────
  insert into posts (classroom_id, author_id, type, title, body, due_date, created_at)
  values (c, t, 'notice', '겨울방학식 안내',
          '방학식은 1교시 대청소, 2교시 방학식 순서로 진행하고 급식 없이 11시 30분에 하교합니다. 사물함은 전날까지 모두 비워 주세요.',
          today + 8, now() - interval '2 days')
  returning id into p_pin;

  insert into posts (classroom_id, author_id, type, title, body, due_date, created_at)
  values (c, t, 'notice', '실습실 노트북 점검',
          '오늘 7교시 뒤에 실습실 노트북 상태를 확인합니다. 자기 자리 노트북 번호와 충전기를 확인해 주세요.',
          today, now() - interval '1 day')
  returning id into p_read1;

  insert into posts (classroom_id, author_id, type, title, body, due_date, link_url, created_at)
  values (c, t, 'notice', '교내 해커톤 참가 신청',
          '2학년 대상 교내 해커톤 참가 신청을 받습니다. 3~4명이 한 팀이고, 팀장이 아래 링크의 양식으로 신청하면 됩니다. 주제는 당일 공개합니다.',
          today + 3, 'https://forms.gle/example', now() - interval '3 days')
  returning id into p_read2;

  insert into posts (classroom_id, author_id, type, title, body, due_date, created_at) values
    (c, t, 'notice', '자리 바꾸기 결과', '이번 달 자리 배치를 교실 뒤 게시판에 붙여 두었습니다. 시력 때문에 앞자리가 필요한 사람은 담임에게 말해 주세요.',
     null, now() - interval '6 days'),
    (c, t, 'notice', '학급 사진 촬영', '졸업앨범에 들어갈 학급 사진을 점심시간에 본관 앞에서 찍습니다. 교복 상의를 꼭 챙겨 주세요.',
     today + 1, now() - interval '4 hours'),
    (c, t, 'newsletter', '2026학년도 겨울방학 생활 안내',
     E'학부모님께.\n\n한 해 동안 학교 교육에 보내 주신 관심에 감사드립니다. 겨울방학은 방학식 다음 날부터 2월 첫째 주까지이며, 개학일에는 정상 수업을 합니다.\n\n방학 중 방과후 전공 심화반(웹 풀스택, 데이터 분석)은 1월 둘째 주부터 3주 동안 오전 9시부터 12시까지 운영합니다. 참가를 원하는 학생은 이번 주 금요일까지 담임교사에게 신청서를 내야 하며, 수강료는 없습니다. 노트북은 학교 실습실 기기를 쓰므로 따로 가져오지 않아도 됩니다.\n\n기숙사는 방학식 당일 오후 2시까지 퇴실해야 하고, 심화반 참가 학생만 방학 중 기숙사를 쓸 수 있습니다. 퇴실할 때 개인 물품은 모두 가져가 주세요.\n\n방학 동안 아르바이트를 하려는 학생은 근로계약서를 쓰기 전에 반드시 담임교사와 상담하도록 지도해 주시기 바랍니다. 가정에서도 자녀의 귀가 시간과 온라인 활동을 살펴봐 주세요.',
     today + 3, now() - interval '1 day'),
    (c, t, 'newsletter', '3학년 현장실습 설명회 참석 안내',
     '2학년 학부모를 대상으로 내년 현장실습과 취업 지원 제도를 설명하는 자리를 마련했습니다. 강당에서 오후 6시 30분에 시작하며, 참석 여부를 회신서로 알려 주세요.',
     today + 6, now() - interval '5 days');

  insert into posts (classroom_id, author_id, type, subject, title, body, due_date, link_url, created_at) values
    (c, t, 'assignment', '자료구조', '연결 리스트 구현', '단일 연결 리스트의 삽입·삭제·탐색을 직접 구현하고 테스트 코드와 함께 올리세요.',
     today, null, now() - interval '5 days'),
    (c, t, 'assignment', '웹프로그래밍', '반응형 포트폴리오 1차 제출', '모바일과 데스크톱에서 모두 깨지지 않게 만들고, 배포 주소를 제출합니다.',
     today + 1, 'https://classroom.github.com/example', now() - interval '4 days'),
    (c, t, 'assignment', '데이터베이스', 'ERD 그리기', '도서관 대출 시스템의 ERD를 그리고 테이블 정의서를 작성합니다. 조별 과제입니다.',
     today + 4, null, now() - interval '2 days'),
    (c, t, 'assignment', '국어', '독서 감상문', '겨울방학 전까지 읽은 책 한 권의 감상문을 1,000자 안팎으로 씁니다.',
     today + 7, null, now() - interval '3 days'),
    (c, t, 'assignment', '수학', '수열 단원 문제풀이', '교과서 142~145쪽 문제를 풀어 공책에 정리합니다.',
     today - 3, null, now() - interval '9 days'),
    (c, s, 'assignment', '영어', '단어 시험 범위 정리', '선생님이 말씀하신 범위: 교재 Unit 9~10 단어. 시험은 수업 시작하자마자 봅니다.',
     today + 2, null, now() - interval '1 day');

  -- 학생이 이미 읽은 글, 홈에 고정한 글
  insert into notification_reads (user_id, post_id) values (s, p_read1), (s, p_read2);
  update profiles set pinned_post_id = p_pin where id in (t, s);

  -- ── 출결 (지난 10번의 등교일) ────────────────────────────
  i := 0;
  d := today;
  while i < 10 loop
    if extract(isodow from d) < 6 then
      insert into attendance (classroom_id, student_id, date, status, reason, updated_by)
      select c, st, d, 'present', null, t from unnest(array[s] || mates) as st;
      i := i + 1;
    end if;
    d := d - 1;
  end loop;

  -- 군데군데 지각·결석·조퇴·인정결석으로 고친다 (변경 이력도 함께 남는다)
  update attendance set status = 'late', reason = '버스 지연'
   where student_id = s and date = (select date from attendance where student_id = s order by date desc offset 2 limit 1);
  update attendance set status = 'excused', reason = '기능경기대회 참가'
   where student_id = s and date = (select date from attendance where student_id = s order by date desc offset 6 limit 1);
  update attendance set status = 'absent', reason = '독감'
   where student_id = mates[1] and date in (select date from attendance where student_id = mates[1] order by date desc offset 1 limit 2);
  update attendance set status = 'early_leave', reason = '병원 진료'
   where student_id = mates[3] and date = (select date from attendance where student_id = mates[3] order by date desc offset 4 limit 1);
  update attendance set status = 'late', reason = '늦잠'
   where student_id = mates[4] and date = today;

  -- ── 내 할일 ──────────────────────────────────────────────
  insert into personal_todos (user_id, title, due_date, done) values
    (s, '정보처리산업기사 필기 접수', today + 5, false),
    (s, '동아리 발표 자료 만들기', today + 2, false),
    (s, '기숙사 퇴실 짐 싸기', today + 7, false),
    (s, '체육복 챙기기', today, true),
    (t, '생활기록부 행동특성 입력', today + 6, false),
    (t, '방학 중 심화반 신청 명단 제출', today + 3, false),
    (t, '학부모 상담 일정 회신', today + 1, true);

  -- ── 챗봇 대화 (학생) ─────────────────────────────────────
  insert into chat_messages (user_id, role, text, status, sources, mascot, created_at) values
    (s, 'user', '이번 주에 내야 하는 과제 뭐 있어?', null, '[]', null, now() - interval '1 day 3 minutes'),
    (s, 'assistant', '이번 주에는 자료구조 연결 리스트 구현, 웹프로그래밍 반응형 포트폴리오 1차 제출, 데이터베이스 ERD 그리기가 있어요. 가장 급한 건 자료구조예요.',
     'answered', '[{"label":"과제: 연결 리스트 구현"},{"label":"과제: 반응형 포트폴리오 1차 제출"},{"label":"과제: ERD 그리기"}]',
     'cat', now() - interval '1 day 2 minutes'),
    (s, 'user', '방학식 날 급식 먹어?', null, '[]', null, now() - interval '1 day 1 minute'),
    (s, 'assistant', '방학식 날은 급식 없이 11시 30분에 하교해요. 사물함은 전날까지 비워 두세요.',
     'answered', '[{"label":"공지: 겨울방학식 안내"}]', 'dog', now() - interval '1 day');
end $$;
