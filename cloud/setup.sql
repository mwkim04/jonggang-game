-- 종강까지 살아남기: 계정마다 저장 한 줄. Supabase의 SQL Editor에 붙여 넣고 Run을 한 번 누르세요.
create table if not exists public.saves (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 20000),
  rev integer not null default 1,
  updated_at timestamptz not null default now()
);

-- 로그인한 사람은 자기 줄만 읽고 쓸 수 있다. 로그인하지 않으면 아무것도 못 본다
alter table public.saves enable row level security;
revoke all on public.saves from anon, authenticated;
grant select, insert, update on public.saves to authenticated;

drop policy if exists "read own save" on public.saves;
drop policy if exists "add own save" on public.saves;
drop policy if exists "change own save" on public.saves;
create policy "read own save" on public.saves for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own save" on public.saves for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own save" on public.saves for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function public.touch_save() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists touch_save on public.saves;
create trigger touch_save before update on public.saves for each row execute function public.touch_save();

-- 게임 설정의 "기록 삭제": 자기 계정과 저장을 함께 지운다
create or replace function public.delete_me() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke all on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;
