-- Mongle: account-owned drafts. Safe to re-run for this schema.
begin;
create table if not exists public.mongle_drafts (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 title text not null check (char_length(title) between 1 and 120),
 body text not null default '' check (char_length(body) <= 100000),
 memo text not null default '' check (char_length(memo) <= 1000),
 sentence text not null default '' check (char_length(sentence) <= 1000),
 kind text not null check (kind in ('seed','scene','continue')),
 status text not null default 'draft' check (status in ('draft','finished')),
 seconds integer not null default 0 check (seconds between 0 and 10000000),
 version integer not null default 1,
 last_write_id uuid not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists mongle_drafts_user_updated on public.mongle_drafts(user_id, updated_at desc);
alter table public.mongle_drafts enable row level security;
revoke all on public.mongle_drafts from anon, authenticated;
grant select on public.mongle_drafts to authenticated;
grant insert (id,user_id,title,body,memo,sentence,kind,status,seconds,last_write_id) on public.mongle_drafts to authenticated;
grant update (title,body,memo,sentence,kind,status,seconds,last_write_id) on public.mongle_drafts to authenticated;
do $$
begin
 if not exists (select 1 from pg_policies where schemaname='public' and tablename='mongle_drafts' and policyname='mongle_read_own') then
  create policy mongle_read_own on public.mongle_drafts for select to authenticated using ((select auth.uid())=user_id);
 end if;
 if not exists (select 1 from pg_policies where schemaname='public' and tablename='mongle_drafts' and policyname='mongle_insert_own') then
  create policy mongle_insert_own on public.mongle_drafts for insert to authenticated with check ((select auth.uid())=user_id);
 end if;
 if not exists (select 1 from pg_policies where schemaname='public' and tablename='mongle_drafts' and policyname='mongle_update_own') then
  create policy mongle_update_own on public.mongle_drafts for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
 end if;
end $$;
create or replace function public.mongle_touch_draft() returns trigger language plpgsql set search_path='' as $$
begin
 new.version := old.version+1;
 new.updated_at := clock_timestamp();
 return new;
end $$;
revoke all on function public.mongle_touch_draft() from public;
grant execute on function public.mongle_touch_draft() to authenticated;
create or replace trigger mongle_draft_version before update on public.mongle_drafts for each row execute function public.mongle_touch_draft();
commit;
