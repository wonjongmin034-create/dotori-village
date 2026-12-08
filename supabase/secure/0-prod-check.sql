-- [운영 이전 0단계] 지금 운영 서버 모양 살펴보기 — 읽기만 한다 (아무것도 바꾸지 않음)
-- dotori-village 프로젝트의 SQL Editor 에서 실행. 학생 이름·비밀번호는 나오지 않는다 (반 이름표와 개수만).
select '1 반' as 종류, c.code as 이름,
       (select count(*) from public.villages v where v.class_code = c.code)::text as 값,
       coalesce((select max(v.last_seen)::date::text from public.villages v where v.class_code = c.code), '') as 비고
  from public.classes c
union all
select '2 비밀번호 모양',
       case when pin = '' then '비어 있음(초기화됨)' when pin ~ '^[0-9]{4}$' then '숫자 4자리' when pin ~ '^[0-9]{1,3}$' then '숫자 1~3자리' else '그 밖' end,
       count(*)::text, ''
  from public.villages group by 2
union all
select '3 표', tablename, '', '' from pg_tables where schemaname = 'public'
union all
select '4 함수', p.proname, pg_get_function_identity_arguments(p.oid), '' from pg_proc p where p.pronamespace = 'public'::regnamespace
union all
select '5 정책', schemaname || '.' || tablename, policyname, array_to_string(roles, ',') from pg_policies where schemaname in ('public', 'storage', 'realtime')
union all
select '6 확장', extname, extversion, '' from pg_extension
order by 1, 2;
