-- ============================================================================
-- ReadBible · Supabase 무료 클라우드 동기화 + 공유용 역본 Storage 초기 설정 SQL
-- Supabase Dashboard → SQL Editor → New query → 전체 복사/붙여넣기 → Run
-- (기존 weather-widget 프로젝트에 그대로 추가 실행해도 충돌 없이 공존합니다)
-- ============================================================================

-- 1. 개인 통독/기록 JSON 동기화 테이블 (동기화 키 기반, 목록 조회 차단)
create table if not exists public.readbible_sync (
  sync_key text primary key check (char_length(sync_key) >= 8),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.readbible_sync enable row level security;
drop policy if exists "deny_direct_access" on public.readbible_sync;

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

-- 2. 공유용 성경 역본 카탈로그 테이블 (관리자가 올린 역본 메타데이터 목록)
create table if not exists public.readbible_catalog (
  key text primary key,
  label text not null,
  short_label text not null,
  storage_path text not null,
  verse_count integer not null default 0,
  size_bytes bigint not null default 0,
  sort_order integer not null default 100,
  updated_at timestamptz not null default now()
);

alter table public.readbible_catalog enable row level security;

drop policy if exists "readbible_catalog_public_read" on public.readbible_catalog;
create policy "readbible_catalog_public_read"
  on public.readbible_catalog for select
  to anon, authenticated
  using (true);

create or replace function public.upsert_readbible_catalog(
  p_key text,
  p_label text,
  p_short_label text,
  p_storage_path text,
  p_verse_count integer default 0,
  p_size_bytes bigint default 0,
  p_sort_order integer default 100
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
begin
  insert into public.readbible_catalog (key, label, short_label, storage_path, verse_count, size_bytes, sort_order, updated_at)
  values (trim(p_key), trim(p_label), trim(p_short_label), trim(p_storage_path), p_verse_count, p_size_bytes, p_sort_order, v_now)
  on conflict (key)
  do update set
    label = excluded.label,
    short_label = excluded.short_label,
    storage_path = excluded.storage_path,
    verse_count = excluded.verse_count,
    size_bytes = excluded.size_bytes,
    sort_order = excluded.sort_order,
    updated_at = v_now;
  return v_now;
end;
$$;

create or replace function public.delete_readbible_catalog(p_key text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.readbible_catalog where key = trim(p_key);
  return true;
end;
$$;

grant execute on function public.upsert_readbible_catalog(text, text, text, text, integer, bigint, integer) to anon, authenticated;
grant execute on function public.delete_readbible_catalog(text) to anon, authenticated;

-- 3. 공유용 성경 JSON 저장용 Storage 버킷 (파일당 최대 15MB, application/json)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'readbible-bibles',
  'readbible-bibles',
  true,
  15728640,
  array['application/json', 'text/plain', 'application/octet-stream']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 15728640,
  allowed_mime_types = array['application/json', 'text/plain', 'application/octet-stream'];

drop policy if exists "readbible_bibles_public_read" on storage.objects;
create policy "readbible_bibles_public_read"
  on storage.objects for select
  using (bucket_id = 'readbible-bibles');

drop policy if exists "readbible_bibles_upload" on storage.objects;
create policy "readbible_bibles_upload"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'readbible-bibles');

drop policy if exists "readbible_bibles_update" on storage.objects;
create policy "readbible_bibles_update"
  on storage.objects for update
  to anon, authenticated
  using (bucket_id = 'readbible-bibles');

drop policy if exists "readbible_bibles_delete" on storage.objects;
create policy "readbible_bibles_delete"
  on storage.objects for delete
  to anon, authenticated
  using (bucket_id = 'readbible-bibles');
