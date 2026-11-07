-- ============================================================
--  س.ح.ن — ساختار پایگاه داده (Supabase / PostgreSQL)
--  این فایل را یک‌بار در Supabase > SQL Editor اجرا کنید.
--  چند بار اجرا کردنش هم بی‌خطر است (idempotent).
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- ۱) پروفایل‌ها ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'user'
);
alter table public.profiles add column if not exists first_name text not null default '';
alter table public.profiles add column if not exists last_name  text not null default '';
alter table public.profiles add column if not exists phone      text not null default '';
alter table public.profiles add column if not exists status     text not null default 'active';
alter table public.profiles add column if not exists access_all boolean not null default true;
alter table public.profiles add column if not exists created_at timestamptz not null default now();

-- نقش‌ها/وضعیت‌های قدیمی (هر مقداری که بوده) به مقدارهای مجاز تبدیل می‌شوند
update public.profiles set role = case when lower(coalesce(role,'')) in ('employee','admin','staff','manager') then 'employee' else 'user' end
  where role is distinct from case when lower(coalesce(role,'')) in ('employee','admin','staff','manager') then 'employee' else 'user' end;
update public.profiles set status = 'active' where status is null or status not in ('active','blocked');

alter table public.profiles drop constraint if exists profiles_role_chk;
alter table public.profiles add  constraint profiles_role_chk   check (role in ('user','employee'));
alter table public.profiles drop constraint if exists profiles_status_chk;
alter table public.profiles add  constraint profiles_status_chk check (status in ('active','blocked'));

-- ---------- ۲) صفحه‌ها و محتوای سایت کاربر ----------
create table if not exists public.pages (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.pages(id) on delete cascade,
  root_id uuid,
  kind text not null default 'page'
       check (kind in ('page','card','writing','link','dropdown','audio')),
  title text not null default '',
  body text not null default '',
  icon text not null default 'folder',
  image text not null default '',
  url text not null default '',
  options jsonb not null default '[]'::jsonb,
  media text not null default '',
  sort bigint not null default (extract(epoch from now()) * 1000)::bigint,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pages_parent_idx on public.pages(parent_id);
create index if not exists pages_root_idx   on public.pages(root_id);

-- «بخش» هر آیتم (صفحه‌ی سطح اول) را خودکار پر می‌کند
create or replace function public.pages_set_root() returns trigger
language plpgsql as $$
begin
  if new.parent_id is null then
    new.kind := 'page';
    new.root_id := new.id;
  else
    select root_id into new.root_id from public.pages where id = new.parent_id;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists pages_set_root_trg on public.pages;
create trigger pages_set_root_trg before insert or update on public.pages
  for each row execute function public.pages_set_root();

-- ---------- ۳) دسترسی کاربر به بخش‌ها ----------
-- اگر profiles.access_all = true باشد کاربر همه‌ی بخش‌ها را می‌بیند؛
-- در غیر این صورت فقط بخش‌هایی که در این جدول برایش ثبت شده.
create table if not exists public.page_access (
  user_id uuid not null references public.profiles(id) on delete cascade,
  page_id uuid not null references public.pages(id)    on delete cascade,
  primary key (user_id, page_id)
);

-- ---------- ۴) کدهای کارمند ----------
create table if not exists public.employee_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  max_uses int not null default 1,        -- 0 = نامحدود
  uses int not null default 0,
  used_by uuid references public.profiles(id) on delete set null,
  used_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index if not exists employee_codes_code_uq on public.employee_codes (lower(code));

-- ---------- ۵) توابع کمکی ----------
create or replace function public.is_employee() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and role = 'employee' and status = 'active');
$$;

create or replace function public.can_view_root(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.status = 'active'
      and ( p.role = 'employee' or p.access_all
            or exists (select 1 from public.page_access a
                       where a.user_id = p.id and a.page_id = rid) )
  );
$$;

-- ---------- ۶) ساخت خودکار پروفایل هنگام ثبت‌نام ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, role, first_name, last_name, phone)
  values (new.id, new.email, 'user',
          coalesce(new.raw_user_meta_data->>'first_name',''),
          coalesce(new.raw_user_meta_data->>'last_name',''),
          coalesce(new.raw_user_meta_data->>'phone',''))
  on conflict (id) do nothing;
  return new;
exception when others then
  raise warning 'handle_new_user: %', sqlerrm;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- کاربران قدیمیِ بدون پروفایل / با مشخصات خالی را کامل می‌کند (اگر خطا داد، بقیه‌ی نصب متوقف نمی‌شود)
do $$
begin
  insert into public.profiles (id, email, role)
    select u.id, u.email, 'user' from auth.users u
    where not exists (select 1 from public.profiles p where p.id = u.id);
exception when others then
  raise notice 'ساخت پروفایل برای کاربران قدیمی انجام نشد: %', sqlerrm;
end $$;
do $$
begin
  update public.profiles p set
    first_name = coalesce(nullif(p.first_name,''), u.raw_user_meta_data->>'first_name', ''),
    last_name  = coalesce(nullif(p.last_name,''),  u.raw_user_meta_data->>'last_name',  ''),
    phone      = coalesce(nullif(p.phone,''),      u.raw_user_meta_data->>'phone',      ''),
    email      = coalesce(p.email, u.email)
  from auth.users u where u.id = p.id;
exception when others then
  raise notice 'تکمیل مشخصات کاربران قدیمی انجام نشد: %', sqlerrm;
end $$;

-- ---------- ۷) امنیت سطح ردیف (RLS) ----------
alter table public.profiles       enable row level security;
alter table public.pages          enable row level security;
alter table public.page_access    enable row level security;
alter table public.employee_codes enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.is_employee());

drop policy if exists pages_select on public.pages;
create policy pages_select on public.pages for select using (public.can_view_root(root_id));
drop policy if exists pages_write on public.pages;
create policy pages_write on public.pages for all
  using (public.is_employee()) with check (public.is_employee());

drop policy if exists access_select on public.page_access;
create policy access_select on public.page_access for select
  using (user_id = auth.uid() or public.is_employee());

drop policy if exists codes_all on public.employee_codes;
create policy codes_all on public.employee_codes for all
  using (public.is_employee()) with check (public.is_employee());

-- تغییر پروفایل و دسترسی فقط از راه توابع زیر (نه مستقیم از مرورگر)
revoke insert, update, delete on public.profiles    from anon, authenticated;
revoke insert, update, delete on public.page_access from anon, authenticated;

-- ---------- ۸) توابع مدیریتی ----------
-- ویرایش مشخصات و دسترسی توسط کارمند
create or replace function public.admin_save_person(
  p_id uuid, p_first text, p_last text, p_phone text, p_email text,
  p_role text, p_status text, p_access_all boolean, p_pages uuid[],
  p_password text default null, p_confirm boolean default false
) returns void
language plpgsql security definer set search_path = public, auth, extensions as $$
declare me uuid := auth.uid();
begin
  if not public.is_employee() then raise exception 'forbidden'; end if;
  if p_role not in ('user','employee') or p_status not in ('active','blocked') then
    raise exception 'bad_value';
  end if;
  if p_id = me then               -- کارمند نمی‌تواند نقش/وضعیت خودش را خراب کند
    p_role := 'employee'; p_status := 'active';
  end if;

  update public.profiles set
    first_name = coalesce(p_first,''), last_name = coalesce(p_last,''),
    phone = coalesce(p_phone,''), role = p_role, status = p_status,
    access_all = coalesce(p_access_all, true),
    email = coalesce(nullif(trim(p_email),''), email)
  where id = p_id;
  if not found then raise exception 'not_found'; end if;

  if p_email is not null and trim(p_email) <> '' then
    update auth.users set email = lower(trim(p_email)) where id = p_id and email is distinct from lower(trim(p_email));
    update auth.identities set identity_data = identity_data || jsonb_build_object('email', lower(trim(p_email)))
      where user_id = p_id and provider = 'email';
  end if;
  if p_password is not null and length(p_password) >= 6 then
    update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')) where id = p_id;
  end if;
  if p_confirm then
    update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = p_id;
  end if;

  delete from public.page_access where user_id = p_id;
  if not coalesce(p_access_all, true) and p_pages is not null then
    insert into public.page_access (user_id, page_id)
      select p_id, pg.id from public.pages pg
      where pg.id = any(p_pages) and pg.parent_id is null
    on conflict do nothing;
  end if;
end $$;

-- حذف کامل کاربر (حساب ورود + پروفایل + دسترسی‌ها)
create or replace function public.admin_delete_person(p_id uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_employee() then raise exception 'forbidden'; end if;
  if p_id = auth.uid() then raise exception 'cannot_delete_self'; end if;
  delete from auth.users where id = p_id;
end $$;

-- ورود کارمند با کد (کد مصرف می‌شود)
create or replace function public.redeem_employee_code(p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare c public.employee_codes%rowtype;
begin
  if auth.uid() is null then raise exception 'auth_required'; end if;
  select * into c from public.employee_codes
   where lower(code) = lower(trim(p_code)) and (max_uses = 0 or uses < max_uses)
   for update;
  if not found then return false; end if;
  update public.employee_codes
     set uses = uses + 1, used_by = auth.uid(), used_at = now() where id = c.id;
  update public.profiles set role = 'employee', status = 'active' where id = auth.uid();
  return true;
end $$;

-- ویرایش مشخصات توسط خود کاربر
create or replace function public.update_my_profile(p_first text, p_last text, p_phone text) returns void
language sql security definer set search_path = public as $$
  update public.profiles set first_name = coalesce(p_first,''), last_name = coalesce(p_last,''),
         phone = coalesce(p_phone,'') where id = auth.uid();
$$;

grant execute on function public.is_employee(), public.can_view_root(uuid),
  public.admin_save_person(uuid,text,text,text,text,text,text,boolean,uuid[],text,boolean),
  public.admin_delete_person(uuid), public.redeem_employee_code(text),
  public.update_my_profile(text,text,text) to authenticated;
grant select on public.profiles, public.pages, public.page_access to authenticated;
grant select, insert, update, delete on public.pages, public.employee_codes to authenticated;

-- ============================================================
--  اگر در اجرا خطایی دیدید، متن کامل خطا را بفرستید.
--  اولین کارمند را دستی بسازید (یک‌بار):
--    update public.profiles set role = 'employee' where email = 'ایمیل-شما@example.com';
--  بعد از آن همه‌چیز از داخل پنل کارمند مدیریت می‌شود.
-- ============================================================

-- به API اطلاع می‌دهد جدول‌ها و توابع تازه را بشناسد (اگر پیام «جدول ساخته نشده» ماند)
notify pgrst, 'reload schema';
