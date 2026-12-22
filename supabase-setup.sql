-- ============================================================================
-- ReadBible · Supabase 무료 클라우드 동기화 초기 설정 SQL
-- Supabase Dashboard → SQL Editor → New query → 전체 복사/붙여넣기 → Run
-- (기존 weather-widget 프로젝트에 그대로 추가 실행해도 충돌 없이 공존합니다)
-- ============================================================================

-- 1. 성경 통독/기록 JSON 동기화 테이블 (동기화 키 기반, 목록 조회 차단)
-- ※ 성경 본문(bible.json)은 업로드하지 않고 개인 통독표·형광펜·묵상 메모·내 말씀만 저장합니다.
create table if not exists public.readbible_sync (
  sync_key text primary key check (char_length(sync_key) >= 8),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.readbible_sync enable row level security;

-- 직접 테이블 접근 차단 — 아래 RPC 함수로 정확한 sync_key를 아는 기기만 접근 허용
drop policy if exists "deny_direct_access" on public.readbible_sync;

-- 2. RPC: 통독 데이터 불러오기
create or replace function public.get_readbible(p_sync_key text)
returns table (data jsonb, updated_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_sync_key is null or char_length(trim(p_sync_key)) < 8 then
    raise exception 'sync_key must be at least 8 characters';
  end if;

  return query
  select r.data, r.updated_at
  from public.readbible_sync r
  where r.sync_key = trim(p_sync_key)
  limit 1;
end;
$$;

-- 3. RPC: 통독 데이터 저장/업데이트
create or replace function public.upsert_readbible(p_sync_key text, p_data jsonb)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
begin
  if p_sync_key is null or char_length(trim(p_sync_key)) < 8 then
    raise exception 'sync_key must be at least 8 characters';
  end if;

  insert into public.readbible_sync (sync_key, data, updated_at)
  values (trim(p_sync_key), p_data, v_now)
  on conflict (sync_key)
  do update set
    data = excluded.data,
    updated_at = v_now;

  return v_now;
end;
$$;

grant execute on function public.get_readbible(text) to anon, authenticated;
grant execute on function public.upsert_readbible(text, jsonb) to anon, authenticated;
