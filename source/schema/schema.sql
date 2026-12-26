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
-- «مدیر اصلی»: همیشه دقیقاً یک کارمند (فقط او کارمندان و کدها را مدیریت می‌کند)
alter table public.profiles add column if not exists is_owner boolean not null default false;
create unique index if not exists profiles_one_owner on public.profiles (is_owner) where is_owner;
alter table public.profiles add column if not exists is_root boolean not null default false;

-- پروفایلِ بدون حساب ورود را پاک و کلید خارجی را با «حذف زنجیره‌ای» دوباره می‌سازد
-- (بدون این، حذف کاربر با خطای profiles_id_fkey رد می‌شود)
delete from public.profiles p where not exists (select 1 from auth.users u where u.id = p.id);
alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.profiles add constraint profiles_id_fkey
  foreign key (id) references auth.users(id) on delete cascade;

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
-- شماره‌ی اختیاری آیتم (مثلاً «جک ۲۴»)؛ در هر صفحه یکتا و مرتب‌شده بر اساس شماره
alter table public.pages add column if not exists num integer;
create unique index if not exists pages_parent_num_uq on public.pages(parent_id, num) where num is not null;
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

-- مخفی کردن ریزِ آیتم‌ها از یک کاربر: اگر یک صفحه/آیتم اینجا ثبت شود، خودش و همه‌ی زیرمجموعه‌اش دیده نمی‌شود
create table if not exists public.page_deny (
  user_id uuid not null references public.profiles(id) on delete cascade,
  page_id uuid not null references public.pages(id)    on delete cascade,
  primary key (user_id, page_id)
);

-- ---------- ۴) کارمندان (هر کارمند = یک کد) ----------
-- ورود کارمند فقط با «کد» است. برای هر کد یک حساب پنهان ساخته می‌شود
-- (ایمیل و رمزش از روی همان کد محاسبه می‌شود) و نقشش «کارمند» است.
-- حذف کد = حذف حساب = قطع فوری دسترسی.
drop function if exists public.redeem_employee_code(text);
create table if not exists public.employee_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  label text not null default '',
  code text not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);
create unique index if not exists employee_codes_code_uq on public.employee_codes (upper(code));

-- ---------- ۵) توابع کمکی ----------
create or replace function public.is_employee() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and role = 'employee' and status = 'active');
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and role = 'employee' and status = 'active' and is_owner);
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

-- آیا کاربر فعلی این صفحه/آیتم را می‌بیند؟ (دسترسی به بخش + نبودن در فهرست مخفی‌ها برای خودش و پدرانش)
create or replace function public.can_view_page(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.status = 'active'
      and ( p.role = 'employee'
        or ( ( p.access_all
               or exists (select 1 from public.page_access a
                          where a.user_id = p.id and a.page_id = (select root_id from public.pages where id = pid)) )
             and not exists (
               with recursive up(id, parent_id) as (
                 select g.id, g.parent_id from public.pages g where g.id = pid
                 union all
                 select g.id, g.parent_id from public.pages g join up on g.id = up.parent_id)
               select 1 from up join public.page_deny d on d.page_id = up.id and d.user_id = p.id) ) )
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
alter table public.page_deny      enable row level security;
alter table public.employee_codes enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.is_employee());

drop policy if exists pages_select on public.pages;
create policy pages_select on public.pages for select using (public.can_view_page(id));
drop policy if exists deny_select on public.page_deny;
create policy deny_select on public.page_deny for select
  using (user_id = auth.uid() or public.is_employee());
drop policy if exists pages_write on public.pages;
create policy pages_write on public.pages for all
  using (public.is_employee()) with check (public.is_employee());

drop policy if exists access_select on public.page_access;
create policy access_select on public.page_access for select
  using (user_id = auth.uid() or public.is_employee());

drop policy if exists codes_all on public.employee_codes;
create policy codes_all on public.employee_codes for all
  using (public.is_owner()) with check (public.is_owner());

-- تغییر پروفایل و دسترسی فقط از راه توابع زیر (نه مستقیم از مرورگر)
revoke insert, update, delete on public.profiles    from anon, authenticated;
revoke insert, update, delete on public.page_access from anon, authenticated;
revoke insert, update, delete on public.page_deny   from anon, authenticated;

-- ---------- ۸) توابع مدیریتی ----------
-- ویرایش مشخصات و دسترسی توسط کارمند
drop function if exists public.admin_save_person(uuid,text,text,text,text,text,text,boolean,uuid[],text,boolean);
create or replace function public.admin_save_person(
  p_id uuid, p_first text, p_last text, p_phone text, p_email text,
  p_role text, p_status text, p_access_all boolean, p_pages uuid[],
  p_password text default null, p_confirm boolean default false,
  p_deny uuid[] default null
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
  -- فقط مدیر اصلی می‌تواند به کارمندان دست بزند یا کسی را کارمند کند
  if (p_role = 'employee' or exists (select 1 from public.profiles where id = p_id and role = 'employee'))
     and not public.is_owner() then raise exception 'owner_only'; end if;
  if exists (select 1 from public.profiles where id = p_id and is_owner) then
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

  delete from public.page_deny where user_id = p_id;
  if p_deny is not null and p_role = 'user' then
    insert into public.page_deny (user_id, page_id)
      select p_id, pg.id from public.pages pg where pg.id = any(p_deny)
    on conflict do nothing;
  end if;
end $$;

-- حذف کامل کاربر (حساب ورود + پروفایل + دسترسی‌ها)
create or replace function public.admin_delete_person(p_id uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_employee() then raise exception 'forbidden'; end if;
  if p_id = auth.uid() then raise exception 'cannot_delete_self'; end if;
  if exists (select 1 from public.profiles where id = p_id and is_owner) then raise exception 'owner_protected'; end if;
  if exists (select 1 from public.profiles where id = p_id and role = 'employee') and not public.is_owner() then
    raise exception 'owner_only';
  end if;
  delete from public.page_access where user_id = p_id;
  delete from public.profiles where id = p_id;   -- کدها و دسترسی‌ها همراهش پاک می‌شوند
  delete from auth.users where id = p_id;
end $$;

-- ایمیل/رمز پنهانِ هر کد (باید دقیقاً با js/core.js یکی باشد)
create or replace function public.employee_email(p_code text) returns text
language sql immutable set search_path = public, extensions as $$
  select 'e' || substr(encode(extensions.digest(convert_to(upper(trim(p_code)), 'UTF8'), 'sha256'), 'hex'), 1, 24) || '@staff.shn.invalid';
$$;

-- ساخت حساب کارمند (داخلی؛ مستقیم قابل‌فراخوانی از مرورگر نیست)
create or replace function public._create_employee(p_label text, p_code text, p_by uuid) returns uuid
language plpgsql security definer set search_path = public, auth, extensions as $$
declare uid uuid; old uuid; em text := public.employee_email(p_code); c text := upper(trim(p_code));
begin
  if length(c) < 8 then raise exception 'code_too_short'; end if;
  if exists (select 1 from public.employee_codes where upper(code) = c) then raise exception 'duplicate key'; end if;
  select id into old from auth.users where email = em;
  if old is not null then
    uid := old;   -- حساب از اجرای قبلی مانده؛ دوباره استفاده می‌شود
    update auth.users set encrypted_password = extensions.crypt('shn:' || c, extensions.gen_salt('bf')) where id = uid;
  else
  uid := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em,
      extensions.crypt('shn:' || c, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('first_name', coalesce(p_label,''), 'staff', true), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text,
      jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true), 'email', now(), now(), now());
  end if;
  insert into public.profiles (id, email, role, first_name) values (uid, em, 'employee', coalesce(p_label,''))
    on conflict (id) do update set role = 'employee', first_name = excluded.first_name, status = 'active';
  insert into public.employee_codes (user_id, label, code, created_by) values (uid, coalesce(p_label,''), c, p_by);
  return uid;
end $$;
revoke all on function public._create_employee(text, text, uuid) from public, anon, authenticated;

-- ساخت کارمند جدید از پنل (فقط کارمندان)
create or replace function public.admin_create_employee(p_label text, p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_employee() then raise exception 'forbidden'; end if;
  if not public.is_owner() then raise exception 'owner_only'; end if;
  return public._create_employee(p_label, p_code, auth.uid());
end $$;

-- واگذاری مدیریت اصلی به یک کارمند دیگر (فقط مدیر اصلیِ فعلی)
create or replace function public.transfer_ownership(p_to uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'owner_only'; end if;
  if p_to = auth.uid() then raise exception 'bad_value'; end if;
  if not exists (select 1 from public.profiles where id = p_to and role = 'employee' and status = 'active') then
    raise exception 'not_found';
  end if;
  update public.profiles set is_owner = false where id = auth.uid();
  update public.profiles set is_owner = true where id = p_to;
end $$;

-- مدیر اصلی را نمی‌شود حذف کرد (باید اول مدیریت را به کارمند دیگری داد)
create or replace function public.profiles_protect_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.is_owner then raise exception 'owner_protected'; end if;
  return old;
end $$;
drop trigger if exists profiles_a_protect_owner_trg on public.profiles;
create trigger profiles_a_protect_owner_trg before delete on public.profiles for each row execute function public.profiles_protect_owner();

-- ثبت زمان آخرین ورود
create or replace function public.touch_login() returns void
language sql security definer set search_path = public as $$
  update public.employee_codes set last_login_at = now() where user_id = auth.uid();
$$;

-- ویرایش مشخصات توسط خود کاربر
create or replace function public.update_my_profile(p_first text, p_last text, p_phone text) returns void
language sql security definer set search_path = public as $$
  update public.profiles set first_name = coalesce(p_first,''), last_name = coalesce(p_last,''),
         phone = coalesce(p_phone,'') where id = auth.uid();
$$;

grant execute on function public.is_employee(), public.can_view_root(uuid),
  public.admin_save_person(uuid,text,text,text,text,text,text,boolean,uuid[],text,boolean,uuid[]), public.can_view_page(uuid),
  public.admin_delete_person(uuid), public.admin_create_employee(text,text), public.is_owner(), public.transfer_ownership(uuid), public.touch_login(),
  public.update_my_profile(text,text,text) to authenticated;
grant select on public.profiles, public.pages, public.page_access, public.page_deny to authenticated;
grant select, insert, update, delete on public.pages to authenticated;
grant select, delete on public.employee_codes to authenticated;

-- ---------- ۹) پیام‌رسان ----------
-- کاربر فقط یک گفتگوی «پشتیبانی» دارد که برای همه‌ی کارمندان دیده می‌شود (هر کارمندی می‌تواند جواب بدهد).
-- کارمندان می‌توانند با هم گفتگوی خصوصی و گروه بسازند. فایل‌ها در Storage (باکت خصوصی chat) نگه‌داری می‌شوند.
create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('support','group','direct')),
  title text not null default '',
  owner_id uuid references public.profiles(id) on delete cascade,     -- گفتگوی پشتیبانی: خود کاربر
  created_by uuid references public.profiles(id) on delete set null,
  direct_key text,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  last_text text not null default '',
  last_sender text not null default ''
);
create unique index if not exists chats_support_uq on public.chats(owner_id) where kind = 'support';
create unique index if not exists chats_direct_uq  on public.chats(direct_key) where kind = 'direct';
-- گفتگوی قفل‌شده: کاربر/کارمندِ طرف مقابل حذف شده؛ تاریخچه می‌ماند ولی کسی نمی‌تواند پیام بدهد
alter table public.chats add column if not exists locked boolean not null default false;
alter table public.chats drop constraint if exists chats_owner_id_fkey;
alter table public.chats add constraint chats_owner_id_fkey foreign key (owner_id) references public.profiles(id) on delete set null;

create table if not exists public.chat_members (
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  is_admin boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);
create index if not exists chat_members_user_idx on public.chat_members(user_id);

create table if not exists public.chat_reads (
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,
  sender_name text not null default '',
  sender_role text not null default 'user',
  kind text not null default 'text' check (kind in ('text','image','video','audio','file')),
  body text not null default '' check (char_length(body) <= 4000),
  file_path text, file_name text, file_size bigint, file_mime text, duration int,
  reply_to uuid references public.messages(id) on delete set null,
  reply_name text, reply_text text,
  fwd_name text,
  edited boolean not null default false,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists messages_chat_created_idx on public.messages(chat_id, created_at desc);
create index if not exists messages_chat_updated_idx on public.messages(chat_id, updated_at);
create index if not exists messages_file_idx on public.messages(file_path) where file_path is not null;

-- دسترسی: کاربر → فقط گفتگوی پشتیبانیِ خودش؛ کارمند → همه‌ی گفتگوهای پشتیبانی + گروه/خصوصی‌هایی که عضوشان است
create or replace function public.chat_can(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles me
    join public.chats c on c.id = cid
    where me.id = auth.uid() and me.status = 'active'
      and ( (c.kind = 'support' and (c.owner_id = me.id or me.role = 'employee'))
         or exists (select 1 from public.chat_members m where m.chat_id = c.id and m.user_id = me.id) )
  );
$$;
create or replace function public.chat_locked(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select locked from public.chats where id = cid), false);
$$;
create or replace function public.chat_is_admin(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_employee() and exists (select 1 from public.chat_members
    where chat_id = cid and user_id = auth.uid() and is_admin);
$$;
create or replace function public.person_name(pid uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(coalesce(first_name,'') || ' ' || coalesce(last_name,'')), ''), nullif(email,''), 'کاربر')
  from public.profiles where id = pid;
$$;

alter table public.chats        enable row level security;
alter table public.chat_members enable row level security;
alter table public.chat_reads   enable row level security;
alter table public.messages     enable row level security;

drop policy if exists chats_select on public.chats;
create policy chats_select on public.chats for select using (public.chat_can(id));
drop policy if exists chat_members_select on public.chat_members;
create policy chat_members_select on public.chat_members for select using (public.chat_can(chat_id));
drop policy if exists chat_reads_select on public.chat_reads;
create policy chat_reads_select on public.chat_reads for select using (user_id = auth.uid());
drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select using (public.chat_can(chat_id));
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert with check (sender_id = auth.uid() and public.chat_can(chat_id) and not public.chat_locked(chat_id));

revoke all on public.chats, public.chat_members, public.chat_reads, public.messages from anon;
revoke insert, update, delete on public.chats, public.chat_members, public.chat_reads from authenticated;
revoke update, delete on public.messages from authenticated;
grant select on public.chats, public.chat_members, public.chat_reads to authenticated;
grant select, insert on public.messages to authenticated;

-- پیش از ثبت پیام: فرستنده، پیش‌نمایش پاسخ و مسیر فایل را سرور تعیین/بررسی می‌کند
create or replace function public.messages_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; own boolean;
begin
  if public.chat_locked(new.chat_id) then raise exception 'chat_locked'; end if;
  new.sender_id := auth.uid();
  select coalesce(nullif(trim(coalesce(first_name,'') || ' ' || coalesce(last_name,'')), ''), 'کاربر'), role
    into new.sender_name, new.sender_role from public.profiles where id = auth.uid();
  new.created_at := now(); new.updated_at := new.created_at;
  new.edited := false; new.deleted := false;
  new.body := coalesce(new.body, '');
  if new.kind = 'text' then
    new.file_path := null; new.file_name := null; new.file_size := null; new.file_mime := null; new.duration := null;
    if length(trim(new.body)) = 0 then raise exception 'empty_message'; end if;
  else
    if new.file_path is null or length(new.file_path) = 0 then raise exception 'file_required'; end if;
    own := new.file_path like new.chat_id::text || '/%';
    if not own then                      -- فوروارد: فایل باید در گفتگویی باشد که فرستنده به آن دسترسی دارد
      if not exists (select 1 from public.messages m where m.file_path = new.file_path and not m.deleted and public.chat_can(m.chat_id)) then
        raise exception 'file_forbidden';
      end if;
    end if;
  end if;
  new.reply_name := null; new.reply_text := null;
  if new.reply_to is not null then
    select m.sender_name as nm, case when m.deleted then 'پیام حذف شده'
             when m.kind <> 'text' and m.body = '' then public.chat_kind_label(m.kind, m.file_name) else left(m.body, 140) end as tx
      into r from public.messages m where m.id = new.reply_to and m.chat_id = new.chat_id;
    if found then new.reply_name := r.nm; new.reply_text := r.tx; else new.reply_to := null; end if;
  end if;
  return new;
end $$;

create or replace function public.chat_kind_label(k text, fname text) returns text
language sql immutable as $$
  select case k when 'image' then 'تصویر' when 'video' then 'ویدیو' when 'audio' then 'پیام صوتی'
                else coalesce(nullif('فایل: ' || coalesce(fname,''), 'فایل: '), 'فایل') end;
$$;

create or replace function public.messages_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.chats set last_at = new.created_at,
    last_text = case when new.body <> '' then left(new.body, 140) else public.chat_kind_label(new.kind, new.file_name) end,
    last_sender = new.sender_name
  where id = new.chat_id;
  insert into public.chat_reads (chat_id, user_id, last_read_at) values (new.chat_id, new.sender_id, new.created_at)
    on conflict (chat_id, user_id) do update set last_read_at = excluded.last_read_at;
  return new;
end $$;

drop trigger if exists messages_before_trg on public.messages;
create trigger messages_before_trg before insert on public.messages for each row execute function public.messages_before();
drop trigger if exists messages_after_trg on public.messages;
create trigger messages_after_trg after insert on public.messages for each row execute function public.messages_after();

create or replace function public.chat_refresh_last(cid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  select * into m from public.messages where chat_id = cid and not deleted order by created_at desc limit 1;
  if found then
    update public.chats set last_at = m.created_at, last_sender = m.sender_name,
      last_text = case when m.body <> '' then left(m.body, 140) else public.chat_kind_label(m.kind, m.file_name) end where id = cid;
  else
    update public.chats set last_text = '', last_sender = '' where id = cid;
  end if;
end $$;

-- ویرایش و حذف پیام (فقط فرستنده)
create or replace function public.edit_message(p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_id;
  if not found or m.sender_id is distinct from auth.uid() or m.deleted then raise exception 'forbidden'; end if;
  if not public.chat_can(m.chat_id) or public.chat_locked(m.chat_id) then raise exception 'forbidden'; end if;
  if m.kind = 'text' and length(trim(coalesce(p_body,''))) = 0 then raise exception 'empty_message'; end if;
  if char_length(coalesce(p_body,'')) > 4000 then raise exception 'too_long'; end if;
  update public.messages set body = coalesce(p_body,''), edited = true, updated_at = now() where id = p_id;
  perform public.chat_refresh_last(m.chat_id);
end $$;

create or replace function public.delete_message(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_id;
  if not found or m.sender_id is distinct from auth.uid() then raise exception 'forbidden'; end if;
  if not public.chat_can(m.chat_id) then raise exception 'forbidden'; end if;
  update public.messages set deleted = true, body = '', file_path = null, file_name = null, file_size = null,
         file_mime = null, duration = null, edited = false, updated_at = now() where id = p_id;
  if m.file_path is not null and not exists (select 1 from public.messages where file_path = m.file_path) then
    begin delete from storage.objects where bucket_id = 'chat' and name = m.file_path;
    exception when others then null; end;
  end if;
  perform public.chat_refresh_last(m.chat_id);
end $$;

-- گفتگوی پشتیبانیِ کاربر (اگر نبود ساخته می‌شود)
create or replace function public.support_chat() returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid; me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid();
  if not found or me.status <> 'active' or me.role <> 'user' then raise exception 'forbidden'; end if;
  select id into cid from public.chats where kind = 'support' and owner_id = me.id;
  if cid is null then
    insert into public.chats (kind, title, owner_id, created_by) values ('support', 'پشتیبانی', me.id, me.id)
      on conflict do nothing returning id into cid;
    if cid is null then select id into cid from public.chats where kind = 'support' and owner_id = me.id; end if;
  end if;
  return cid;
end $$;

-- گفتگوی خصوصی بین دو کارمند
create or replace function public.chat_direct(p_other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid; k text; me uuid := auth.uid();
begin
  if not public.is_employee() or p_other = me
     or not exists (select 1 from public.profiles where id = p_other and role = 'employee' and status = 'active') then
    raise exception 'forbidden';
  end if;
  k := least(me::text, p_other::text) || ':' || greatest(me::text, p_other::text);
  select id into cid from public.chats where direct_key = k;
  if cid is null then
    insert into public.chats (kind, created_by, direct_key) values ('direct', me, k) returning id into cid;
    insert into public.chat_members (chat_id, user_id) values (cid, me), (cid, p_other);
  end if;
  return cid;
end $$;

-- گروه کارمندان
create or replace function public.chat_create_group(p_title text, p_members uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid; me uuid := auth.uid();
begin
  if not public.is_employee() then raise exception 'forbidden'; end if;
  if length(trim(coalesce(p_title,''))) = 0 then raise exception 'title_required'; end if;
  insert into public.chats (kind, title, created_by) values ('group', left(trim(p_title), 80), me) returning id into cid;
  insert into public.chat_members (chat_id, user_id, is_admin) values (cid, me, true);
  insert into public.chat_members (chat_id, user_id)
    select cid, p.id from public.profiles p
    where p.id = any(coalesce(p_members, '{}')) and p.id <> me and p.role = 'employee' and p.status = 'active'
  on conflict do nothing;
  return cid;
end $$;

create or replace function public.chat_add_members(p_chat uuid, p_members uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.chats where id = p_chat and kind = 'group') or not public.chat_is_admin(p_chat) then raise exception 'forbidden'; end if;
  insert into public.chat_members (chat_id, user_id)
    select p_chat, p.id from public.profiles p
    where p.id = any(coalesce(p_members, '{}')) and p.role = 'employee' and p.status = 'active'
  on conflict do nothing;
end $$;

create or replace function public.chat_remove_member(p_chat uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.chats where id = p_chat and kind = 'group') or not public.chat_is_admin(p_chat) or p_user = auth.uid() then raise exception 'forbidden'; end if;
  delete from public.chat_members where chat_id = p_chat and user_id = p_user;
  delete from public.chat_reads where chat_id = p_chat and user_id = p_user;
end $$;

create or replace function public.chat_set_admin(p_chat uuid, p_user uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.chats where id = p_chat and kind = 'group') or not public.chat_is_admin(p_chat) then raise exception 'forbidden'; end if;
  if p_user = auth.uid() and not p_admin and (select count(*) from public.chat_members where chat_id = p_chat and is_admin) < 2 then
    raise exception 'last_admin';
  end if;
  update public.chat_members set is_admin = coalesce(p_admin, false) where chat_id = p_chat and user_id = p_user;
end $$;

create or replace function public.chat_rename(p_chat uuid, p_title text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.chats where id = p_chat and kind = 'group') or not public.chat_is_admin(p_chat) then raise exception 'forbidden'; end if;
  if length(trim(coalesce(p_title,''))) = 0 then raise exception 'title_required'; end if;
  update public.chats set title = left(trim(p_title), 80) where id = p_chat;
end $$;

create or replace function public.chat_leave(p_chat uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.chats where id = p_chat and kind = 'group') then raise exception 'forbidden'; end if;
  delete from public.chat_members where chat_id = p_chat and user_id = me;
  delete from public.chat_reads where chat_id = p_chat and user_id = me;
  if not exists (select 1 from public.chat_members where chat_id = p_chat) then
    delete from public.chats where id = p_chat;
  elsif not exists (select 1 from public.chat_members where chat_id = p_chat and is_admin) then
    update public.chat_members set is_admin = true
      where chat_id = p_chat and user_id = (select user_id from public.chat_members where chat_id = p_chat order by joined_at limit 1);
  end if;
end $$;

create or replace function public.chat_delete(p_chat uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.chats where id = p_chat and kind = 'group') or not public.chat_is_admin(p_chat) then raise exception 'forbidden'; end if;
  begin delete from storage.objects where bucket_id = 'chat' and name like p_chat::text || '/%';
  exception when others then null; end;
  delete from public.chats where id = p_chat;
end $$;

create or replace function public.mark_read(p_chat uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.chat_can(p_chat) then raise exception 'forbidden'; end if;
  insert into public.chat_reads (chat_id, user_id, last_read_at) values (p_chat, auth.uid(), now())
    on conflict (chat_id, user_id) do update set last_read_at = now();
end $$;

-- فهرست گفتگوهای من (با تعداد نخوانده)
drop function if exists public.my_chats();
create or replace function public.my_chats() returns table (
  id uuid, kind text, title text, sub text, last_at timestamptz, last_text text, last_sender text,
  unread bigint, members bigint, peer_id uuid, locked boolean
) language sql stable security definer set search_path = public as $$
  with me as (select p.id, p.role from public.profiles p where p.id = auth.uid() and p.status = 'active')
  select c.id, c.kind,
    case when c.locked and c.kind <> 'group' then c.title
         when c.kind = 'support' then (case when me.role = 'employee' then public.person_name(c.owner_id) else 'پشتیبانی' end)
         when c.kind = 'direct'  then public.person_name((select m.user_id from public.chat_members m where m.chat_id = c.id and m.user_id <> me.id limit 1))
         else c.title end,
    case when c.kind = 'support' and me.role = 'employee' then coalesce((select nullif(coalesce(nullif(pp.phone,''), pp.email),'') from public.profiles pp where pp.id = c.owner_id), '')
         else '' end,
    c.last_at, c.last_text, c.last_sender,
    (select count(*) from public.messages m where m.chat_id = c.id and not m.deleted and m.sender_id is distinct from me.id
        and m.created_at > coalesce((select r.last_read_at from public.chat_reads r where r.chat_id = c.id and r.user_id = me.id), '-infinity'::timestamptz)),
    case when c.kind = 'group' then (select count(*) from public.chat_members m where m.chat_id = c.id) else 0 end,
    case when c.kind = 'direct' then (select m.user_id from public.chat_members m where m.chat_id = c.id and m.user_id <> me.id limit 1)
         when c.kind = 'support' then c.owner_id else null end,
    c.locked
  from public.chats c, me
  where public.chat_can(c.id)
    and (c.kind <> 'support' or c.last_text <> '' or c.owner_id = me.id)
  order by c.last_at desc;
$$;

create or replace function public.unread_total() returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(unread), 0)::bigint from public.my_chats();
$$;

-- اعضای یک گفتگو (با نام)
create or replace function public.chat_members_info(p_chat uuid) returns table (user_id uuid, name text, is_admin boolean, role text)
language sql stable security definer set search_path = public as $$
  select m.user_id, public.person_name(m.user_id), m.is_admin, p.role
  from public.chat_members m join public.profiles p on p.id = m.user_id
  where m.chat_id = p_chat and public.chat_can(p_chat)
  order by m.is_admin desc, m.joined_at;
$$;

-- ---------- فایل‌های پیام‌رسان (Storage) ----------
create or replace function public.chat_file_ok(fname text, for_write boolean) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare cid uuid;
begin
  begin cid := split_part(fname, '/', 1)::uuid; exception when others then return false; end;
  if public.chat_can(cid) then return true; end if;
  if for_write then return false; end if;
  return exists (select 1 from public.messages m where m.file_path = fname and public.chat_can(m.chat_id));
end $$;

-- وقتی کاربر/کارمندی حذف می‌شود: گفتگوهای پشتیبانی و خصوصی‌اش قفل می‌شود و از گروه‌ها خارج می‌شود (گروه‌ها سر جایشان می‌مانند)
create or replace function public.profiles_lock_chats() returns trigger
language plpgsql security definer set search_path = public as $$
declare nm text; g record;
begin
  nm := coalesce(nullif(trim(coalesce(old.first_name,'') || ' ' || coalesce(old.last_name,'')), ''), nullif(old.email,''), 'کاربر حذف‌شده');
  update public.chats set locked = true, title = nm where kind = 'support' and owner_id = old.id;
  for g in select c.id, c.locked from public.chats c join public.chat_members m on m.chat_id = c.id where c.kind = 'direct' and m.user_id = old.id loop
    if g.locked then delete from public.chats where id = g.id;               -- طرف دیگر هم قبلاً حذف شده بود
    else update public.chats set locked = true, title = nm where id = g.id; end if;
  end loop;
  for g in select c.id from public.chats c join public.chat_members m on m.chat_id = c.id where c.kind = 'group' and m.user_id = old.id loop
    delete from public.chat_members where chat_id = g.id and user_id = old.id;
    if not exists (select 1 from public.chat_members where chat_id = g.id) then
      delete from public.chats where id = g.id;
    elsif not exists (select 1 from public.chat_members where chat_id = g.id and is_admin) then
      update public.chat_members set is_admin = true
        where chat_id = g.id and user_id = (select user_id from public.chat_members where chat_id = g.id order by joined_at limit 1);
    end if;
  end loop;
  delete from public.chat_reads where user_id = old.id;
  return old;
end $$;
drop trigger if exists profiles_lock_chats_trg on public.profiles;
create trigger profiles_lock_chats_trg before delete on public.profiles for each row execute function public.profiles_lock_chats();

-- حذف گفتگوی قفل‌شده (فقط کارمند) — یعنی «حذف آن شخص از گفتگوهای من»
create or replace function public.chat_remove(p_chat uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_employee() or not public.chat_can(p_chat)
     or not exists (select 1 from public.chats where id = p_chat and locked and kind in ('support','direct')) then
    raise exception 'forbidden';
  end if;
  begin delete from storage.objects where bucket_id = 'chat' and name like p_chat::text || '/%';
  exception when others then null; end;
  delete from public.chats where id = p_chat;
end $$;

grant execute on function public.chat_locked(uuid), public.chat_remove(uuid), public.chat_can(uuid), public.chat_is_admin(uuid), public.person_name(uuid),
  public.edit_message(uuid,text), public.delete_message(uuid), public.support_chat(), public.chat_direct(uuid),
  public.chat_create_group(text,uuid[]), public.chat_add_members(uuid,uuid[]), public.chat_remove_member(uuid,uuid),
  public.chat_set_admin(uuid,uuid,boolean), public.chat_rename(uuid,text), public.chat_leave(uuid), public.chat_delete(uuid),
  public.mark_read(uuid), public.my_chats(), public.unread_total(), public.chat_members_info(uuid),
  public.chat_file_ok(text,boolean) to authenticated;

do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit) values ('chat', 'chat', false, 52428800)
    on conflict (id) do update set public = false, file_size_limit = 52428800;
  drop policy if exists chat_files_insert on storage.objects;
  create policy chat_files_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'chat' and public.chat_file_ok(name, true));
  drop policy if exists chat_files_select on storage.objects;
  create policy chat_files_select on storage.objects for select to authenticated
    using (bucket_id = 'chat' and public.chat_file_ok(name, false));
exception when others then
  raise notice 'تنظیم Storage پیام‌رسان انجام نشد (در Supabase > Storage یک باکت خصوصی به نام chat بسازید): %', sqlerrm;
end $$;

-- ارسال لحظه‌ای (Realtime): فقط یک «خبر» می‌دهد؛ خود پیام‌ها همچنان با RLS خوانده می‌شوند
do $$
declare t text;
begin
  foreach t in array array['messages','chats'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
              when others then raise notice 'Realtime برای % فعال نشد: %', t, sqlerrm;
    end;
  end loop;
end $$;

-- ---------- ۱۰) کد کارمند اول ----------
-- با همین کد از کارت «کارمند» در سایت وارد شوید، بعد از پنل کدهای دیگر بسازید
-- و (اگر خواستید) همین کد را حذف کنید. اگر قبلاً ساخته شده باشد دوباره ساخته نمی‌شود.
do $$
begin
  -- (در نسخه‌ی مستقل، کد پیش‌فرض ساخته نمی‌شود؛ مدیر اصلی از صفحه‌ی /setup ساخته می‌شود)
  -- اگر مدیر اصلی نبود (مثلاً نصب قدیمی)، قدیمی‌ترین کارمند مدیر اصلی می‌شود
  if not exists (select 1 from public.profiles where is_owner) and not exists (select 1 from public.profiles where is_root) then
    update public.profiles set is_owner = true
     where id = (select p.id from public.profiles p where p.role = 'employee' and p.status = 'active'
                 order by p.created_at, p.id limit 1);
  end if;
end $$;

-- ============================================================
--  کد کارمند اول:  F4Z2-KE9H-T643
--  اگر در اجرا خطایی دیدید، متن کامل خطا را بفرستید.
-- ============================================================

-- ---------- ۱۱) صفحه‌ی من + تم ذخیره‌شده (نسخه ۲۱) ----------
-- «صفحه‌ی من» نسخه‌ی شخصی همه‌ی سایت است: همه‌چیز هست و کاربر مواردی را که نمی‌خواهد «برمی‌دارد».
-- فقط چیزهایی که دسترسی‌شان باز است قابل ثبت‌اند؛ این جدول هرگز دسترسی بسته را باز نمی‌کند.
-- نسخه‌ی ۲۰ جدول user_favorites داشت (فهرست علاقه‌مندی)؛ حذف شد.
drop function if exists public.set_my_favorites(uuid[]);
drop table if exists public.user_favorites;

create table if not exists public.user_hidden (
  user_id uuid not null references public.profiles(id) on delete cascade,
  page_id uuid not null references public.pages(id)    on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, page_id)
);
alter table public.user_hidden enable row level security;
drop policy if exists user_hidden_select on public.user_hidden;
create policy user_hidden_select on public.user_hidden for select
  using (user_id = auth.uid() or public.is_employee());
revoke insert, update, delete on public.user_hidden from anon, authenticated;
grant select on public.user_hidden to authenticated;

-- جایگزینی کل فهرست برداشته‌شده‌ها (حداکثر ۵۰۰۰ مورد؛ فقط موردهایی که کاربر اجازه‌ی دیدنشان را دارد)
create or replace function public.set_my_hidden(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and status = 'active') then raise exception 'forbidden'; end if;
  if coalesce(array_length(p_ids, 1), 0) > 5000 then raise exception 'too many'; end if;
  delete from public.user_hidden where user_id = auth.uid();
  insert into public.user_hidden (user_id, page_id)
    select distinct auth.uid(), g.id from public.pages g
     where g.id = any(coalesce(p_ids, '{}')) and public.can_view_page(g.id);
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.set_my_hidden(uuid[]) to authenticated;

-- تم (رنگ‌ها) ذخیره‌شده‌ی هر کاربر؛ روی همه‌ی دستگاه‌ها اعمال می‌شود
create table if not exists public.user_prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  theme jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_prefs enable row level security;
drop policy if exists user_prefs_select on public.user_prefs;
create policy user_prefs_select on public.user_prefs for select using (user_id = auth.uid());
revoke insert, update, delete on public.user_prefs from anon, authenticated;
grant select on public.user_prefs to authenticated;

create or replace function public.set_my_theme(p_theme jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if p_theme is not null and (jsonb_typeof(p_theme) <> 'object' or octet_length(p_theme::text) > 2000
      or not (p_theme ? 'a' and p_theme ? 'b' and p_theme ? 't')) then raise exception 'invalid theme'; end if;
  insert into public.user_prefs (user_id, theme, updated_at) values (auth.uid(), p_theme, now())
  on conflict (user_id) do update set theme = excluded.theme, updated_at = now();
end $$;
grant execute on function public.set_my_theme(jsonb) to authenticated;

-- ---------- ۱۲) نسخه ۲۲: مدیر اصلی پنهان، قالب‌های تازه، حذف کامل پیام ----------
-- قالب‌های جدید صفحه: ویدیو، معما، یادداشت، سوال، نظرسنجی
alter table public.pages drop constraint if exists pages_kind_check;
alter table public.pages add constraint pages_kind_check
  check (kind in ('page','card','writing','link','dropdown','audio','image','video','riddle','note','question','survey'));

-- یادداشت‌های کاربران (قالب «یادداشت»): هر کاربر چند یادداشت می‌نویسد؛ کارمندان همه را می‌بینند
create table if not exists public.user_notes (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists user_notes_page_idx on public.user_notes(page_id, user_id);
alter table public.user_notes enable row level security;
drop policy if exists user_notes_select on public.user_notes;
create policy user_notes_select on public.user_notes for select using (user_id = auth.uid() or public.is_employee());
revoke insert, update, delete on public.user_notes from anon, authenticated;
grant select on public.user_notes to authenticated;

create or replace function public.save_note(p_page uuid, p_id uuid, p_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if auth.uid() is null or not public.can_view_page(p_page)
     or not exists (select 1 from public.pages where id = p_page and kind = 'note') then raise exception 'forbidden'; end if;
  if length(trim(coalesce(p_body,''))) = 0 then raise exception 'empty_message'; end if;
  if p_id is null then
    insert into public.user_notes (page_id, user_id, body) values (p_page, auth.uid(), trim(p_body)) returning id into rid;
  else
    update public.user_notes set body = trim(p_body), updated_at = now() where id = p_id and user_id = auth.uid() and page_id = p_page returning id into rid;
    if rid is null then raise exception 'forbidden'; end if;
  end if;
  return rid;
end $$;
create or replace function public.delete_note(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.user_notes where id = p_id and (user_id = auth.uid() or public.is_employee());
end $$;

-- پاسخ کاربران به «سوال» و «نظرسنجی» (هر کاربر برای هر صفحه یک پاسخ؛ دوباره ثبت‌کردن جایگزین می‌شود)
create table if not exists public.page_answers (
  page_id uuid not null references public.pages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  answer jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (page_id, user_id)
);
alter table public.page_answers enable row level security;
drop policy if exists page_answers_select on public.page_answers;
create policy page_answers_select on public.page_answers for select using (user_id = auth.uid() or public.is_employee());
revoke insert, update, delete on public.page_answers from anon, authenticated;
grant select on public.page_answers to authenticated;

create or replace function public.save_answer(p_page uuid, p_answer jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.can_view_page(p_page)
     or not exists (select 1 from public.pages where id = p_page and kind in ('question','survey')) then raise exception 'forbidden'; end if;
  if p_answer is null or octet_length(p_answer::text) > 20000 then raise exception 'too_long'; end if;
  insert into public.page_answers (page_id, user_id, answer, updated_at) values (p_page, auth.uid(), p_answer, now())
  on conflict (page_id, user_id) do update set answer = excluded.answer, updated_at = now();
end $$;
create or replace function public.delete_answer(p_page uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.page_answers where page_id = p_page and user_id = auth.uid();
$$;
grant execute on function public.save_note(uuid,uuid,text), public.delete_note(uuid), public.save_answer(uuid,jsonb), public.delete_answer(uuid) to authenticated;

-- ویدیوهای بارگذاری‌شده‌ی کارمندان (باکت عمومی media؛ فقط کارمند می‌نویسد)
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit) values ('media', 'media', true, 52428800)
    on conflict (id) do update set public = true, file_size_limit = 52428800;
  drop policy if exists media_insert on storage.objects;
  create policy media_insert on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_employee());
  drop policy if exists media_delete on storage.objects;
  create policy media_delete on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_employee());
exception when others then
  raise notice 'تنظیم Storage ویدیو انجام نشد (در Supabase > Storage یک باکت عمومی به نام media بسازید): %', sqlerrm;
end $$;

-- مدیریت «صفحه‌ی من» کاربر توسط کارمند
create or replace function public.admin_set_user_hidden(p_user uuid, p_ids uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_employee() then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.profiles where id = p_user and role = 'user') then raise exception 'not_found'; end if;
  if coalesce(array_length(p_ids, 1), 0) > 5000 then raise exception 'too many'; end if;
  delete from public.user_hidden where user_id = p_user;
  insert into public.user_hidden (user_id, page_id) select distinct p_user, g.id from public.pages g where g.id = any(coalesce(p_ids, '{}'));
  get diagnostics n = row_count;
  return n;
end $$;
create or replace function public.admin_reset_user_theme(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_employee() then raise exception 'forbidden'; end if;
  delete from public.user_prefs where user_id = p_user;
end $$;
grant execute on function public.admin_set_user_hidden(uuid,uuid[]), public.admin_reset_user_theme(uuid) to authenticated;
drop policy if exists user_prefs_select on public.user_prefs;
create policy user_prefs_select on public.user_prefs for select using (user_id = auth.uid() or public.is_employee());

-- ===== مدیر اصلی (root): جدا از همه‌ی کارمندان، برای کارمندان نامرئی، همه‌ی گفتگوها را می‌بیند =====
alter table public.profiles add column if not exists is_root boolean not null default false;
create unique index if not exists profiles_one_root on public.profiles (is_root) where is_root;
create or replace function public.is_root() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'employee' and status = 'active' and is_root);
$$;
-- کارمندان ردیف مدیر اصلی را نمی‌بینند
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.is_root() or (public.is_employee() and not is_root));
-- مدیر اصلی را فقط خودش می‌تواند تغییر دهد یا حذف کند
create or replace function public.profiles_guard_root() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.is_root and auth.uid() is not null and auth.uid() <> old.id then raise exception 'forbidden'; end if;
  if tg_op = 'DELETE' then
    if old.is_root then raise exception 'owner_protected'; end if;
    return old;
  end if;
  return new;
end $$;
drop trigger if exists profiles_a_guard_root_trg on public.profiles;
create trigger profiles_a_guard_root_trg before update or delete on public.profiles for each row execute function public.profiles_guard_root();

-- کد خودِ مدیر اصلی در فهرست کدها دیده/حذف نمی‌شود
drop policy if exists codes_all on public.employee_codes;
create policy codes_all on public.employee_codes for all
  using (public.is_owner() and user_id <> auth.uid()) with check (public.is_owner() and user_id <> auth.uid());

-- ساخت مدیر اصلی (فقط از SQL Editor): select public.create_root('مدیر اصلی', 'کد-دلخواه-حداقل-۸-کاراکتر');
-- مدیریت کارمندان و کدها به او منتقل می‌شود.
create or replace function public.create_root(p_label text, p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if exists (select 1 from public.profiles where is_root) then raise exception 'root_exists'; end if;
  uid := public._create_employee(p_label, p_code, null);
  update public.profiles set is_root = true, is_owner = false where id = uid;
  return uid;
end $$;
revoke all on function public.create_root(text, text) from public, anon, authenticated;

-- مدیر اصلی کد ورود خودش را عوض می‌کند (بعد از آن باید دوباره وارد شود)
create or replace function public.root_set_code(p_code text) returns void
language plpgsql security definer set search_path = public, auth, extensions as $$
declare c text := upper(trim(p_code)); em text := public.employee_email(p_code);
begin
  if not public.is_root() then raise exception 'forbidden'; end if;
  if length(c) < 8 then raise exception 'code_too_short'; end if;
  if exists (select 1 from public.employee_codes where upper(code) = c and user_id <> auth.uid()) or exists (select 1 from auth.users where email = em and id <> auth.uid()) then raise exception 'duplicate key'; end if;
  update auth.users set email = em, encrypted_password = extensions.crypt('shn:' || c, extensions.gen_salt('bf')), updated_at = now() where id = auth.uid();
  update auth.identities set identity_data = identity_data || jsonb_build_object('email', em) where user_id = auth.uid() and provider = 'email';
  update public.profiles set email = em where id = auth.uid();
  update public.employee_codes set code = c where user_id = auth.uid();
end $$;
grant execute on function public.is_root(), public.root_set_code(text) to authenticated;

-- مدیر اصلی همه‌ی گفتگوها را می‌بیند (فقط خواندن؛ نوشتن فقط در گفتگوهایی که عضوشان است یا پشتیبانی)
create or replace function public.chat_can_write(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles me
    join public.chats c on c.id = cid
    where me.id = auth.uid() and me.status = 'active'
      and ( (c.kind = 'support' and (c.owner_id = me.id or me.role = 'employee'))
         or exists (select 1 from public.chat_members m where m.chat_id = c.id and m.user_id = me.id) )
  );
$$;
create or replace function public.chat_can(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.chat_can_write(cid) or (public.is_root() and exists (select 1 from public.chats where id = cid));
$$;
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert
  with check (sender_id = auth.uid() and public.chat_can_write(chat_id) and not public.chat_locked(chat_id));
grant execute on function public.chat_can_write(uuid) to authenticated;

drop function if exists public.my_chats();
create or replace function public.my_chats() returns table (
  id uuid, kind text, title text, sub text, last_at timestamptz, last_text text, last_sender text,
  unread bigint, members bigint, peer_id uuid, locked boolean, watch boolean
) language sql stable security definer set search_path = public as $$
  with me as (select p.id, p.role, p.is_root from public.profiles p where p.id = auth.uid() and p.status = 'active')
  select c.id, c.kind,
    case when c.locked and c.kind <> 'group' then c.title
         when me.is_root and c.kind = 'direct' and not exists (select 1 from public.chat_members m where m.chat_id = c.id and m.user_id = me.id)
              then (select string_agg(public.person_name(m.user_id), ' ⇄ ') from public.chat_members m where m.chat_id = c.id)
         when c.kind = 'support' then (case when me.role = 'employee' then public.person_name(c.owner_id) else 'پشتیبانی' end)
         when c.kind = 'direct'  then public.person_name((select m.user_id from public.chat_members m where m.chat_id = c.id and m.user_id <> me.id limit 1))
         else c.title end,
    case when c.kind = 'support' and me.role = 'employee' then coalesce((select nullif(coalesce(nullif(pp.phone,''), pp.email),'') from public.profiles pp where pp.id = c.owner_id), '')
         else '' end,
    c.last_at, c.last_text, c.last_sender,
    case when public.chat_can_write(c.id) then
      (select count(*) from public.messages m where m.chat_id = c.id and not m.deleted and m.sender_id is distinct from me.id
        and m.created_at > coalesce((select r.last_read_at from public.chat_reads r where r.chat_id = c.id and r.user_id = me.id), '-infinity'::timestamptz))
    else 0 end,
    case when c.kind = 'group' then (select count(*) from public.chat_members m where m.chat_id = c.id) else 0 end,
    case when c.kind = 'direct' then (select m.user_id from public.chat_members m where m.chat_id = c.id and m.user_id <> me.id limit 1)
         when c.kind = 'support' then c.owner_id else null end,
    c.locked,
    not public.chat_can_write(c.id)
  from public.chats c, me
  where public.chat_can(c.id)
    and (c.kind <> 'support' or c.last_text <> '' or c.owner_id = me.id)
  order by c.last_at desc;
$$;
grant execute on function public.my_chats() to authenticated;

-- حذف پیام: هیچ اثری نمی‌ماند (فرستنده یا مدیر اصلی). ردیف چند ساعتی به‌صورت «سنگ‌قبر» می‌ماند
-- تا دستگاه‌های دیگر هم آن را از صفحه پاک کنند، بعد کاملاً از پایگاه داده پاک می‌شود.
create or replace function public.delete_message(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_id;
  if not found or (m.sender_id is distinct from auth.uid() and not public.is_root()) then raise exception 'forbidden'; end if;
  if not public.chat_can(m.chat_id) then raise exception 'forbidden'; end if;
  update public.messages set deleted = true, body = '', file_path = null, file_name = null, file_size = null,
         file_mime = null, duration = null, edited = false, reply_to = null, reply_name = null, reply_text = null, fwd_name = null, updated_at = now() where id = p_id;
  update public.messages set reply_to = null, reply_name = null, reply_text = null, updated_at = now() where reply_to = p_id;
  if m.file_path is not null and not exists (select 1 from public.messages where file_path = m.file_path) then
    begin delete from storage.objects where bucket_id = 'chat' and name = m.file_path;
    exception when others then null; end;
  end if;
  delete from public.messages where deleted and updated_at < now() - interval '6 hours';
  perform public.chat_refresh_last(m.chat_id);
end $$;
delete from public.messages where deleted and updated_at < now() - interval '6 hours';
-- ===== ۱۳) v26: شیفت شماره‌ها بعد از حذف + نمره‌دهی =====
create or replace function public.pages_renumber_after_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.num is null or old.parent_id is null then return old; end if;
  if not exists (select 1 from public.pages where id = old.parent_id) then return old; end if;
  update public.pages set num = -(num - 1) where parent_id = old.parent_id and num > old.num;
  update public.pages set num = -num, sort = (-num) * 1000 where parent_id = old.parent_id and num < 0;
  return old;
end $$;
drop trigger if exists pages_renumber on public.pages;
create trigger pages_renumber after delete on public.pages for each row execute function public.pages_renumber_after_delete();

create table if not exists public.page_ratings (
  page_id uuid not null references public.pages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  score smallint not null check (score between 1 and 3),
  updated_at timestamptz not null default now(),
  primary key (page_id, user_id)
);
create table if not exists public.page_rating_stats (
  page_id uuid primary key references public.pages(id) on delete cascade,
  cnt integer not null default 0, total integer not null default 0
);
alter table public.page_ratings enable row level security;
alter table public.page_rating_stats enable row level security;
drop policy if exists page_ratings_select on public.page_ratings;
create policy page_ratings_select on public.page_ratings for select using (user_id = auth.uid() or public.is_employee());
drop policy if exists page_rating_stats_select on public.page_rating_stats;
create policy page_rating_stats_select on public.page_rating_stats for select using (public.is_employee());
revoke insert, update, delete on public.page_ratings, public.page_rating_stats from anon, authenticated;
grant select on public.page_ratings, public.page_rating_stats to authenticated;

create or replace function public.page_ratings_stats_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid := coalesce(new.page_id, old.page_id); c int; t int;
begin
  select count(*), coalesce(sum(score),0) into c, t from public.page_ratings where page_id = pid;
  if c = 0 then delete from public.page_rating_stats where page_id = pid;
  elsif exists (select 1 from public.pages where id = pid) then
    insert into public.page_rating_stats (page_id, cnt, total) values (pid, c, t)
    on conflict (page_id) do update set cnt = excluded.cnt, total = excluded.total;
  end if;
  return null;
end $$;
drop trigger if exists page_ratings_stats on public.page_ratings;
create trigger page_ratings_stats after insert or update or delete on public.page_ratings for each row execute function public.page_ratings_stats_trg();

create or replace function public.rate_page(p_page uuid, p_score int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if public.is_employee() then raise exception 'employee_cannot_rate'; end if;
  if not exists (select 1 from public.pages where id = p_page and kind <> 'page') then raise exception 'not_found'; end if;
  if p_score is null or p_score = 0 then
    delete from public.page_ratings where page_id = p_page and user_id = auth.uid();
  elsif p_score between 1 and 3 then
    insert into public.page_ratings (page_id, user_id, score) values (p_page, auth.uid(), p_score)
    on conflict (page_id, user_id) do update set score = excluded.score, updated_at = now();
  else raise exception 'bad_score'; end if;
end $$;
revoke all on function public.rate_page(uuid, int) from public, anon;
grant execute on function public.rate_page(uuid, int) to authenticated;

-- ===== ۱۴) v29: مدیر اصلی (is_root) و کارمند اصلی (is_owner) دو نقش جدا =====
-- «کارمند اصلی» = is_owner؛ مدیر اصلی هم همه‌ی اختیارات او را دارد.
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and role = 'employee' and status = 'active' and (is_owner or is_root));
$$;

-- کد مدیر اصلی فقط برای خودش دیده می‌شود
drop policy if exists codes_all on public.employee_codes;
create policy codes_all on public.employee_codes for all
  using (public.is_owner() and user_id <> auth.uid()
         and (public.is_root() or not exists (select 1 from public.profiles r where r.id = user_id and r.is_root)))
  with check (public.is_owner() and user_id <> auth.uid()
         and (public.is_root() or not exists (select 1 from public.profiles r where r.id = user_id and r.is_root)));

-- واگذاری «کارمند اصلی»: خود کارمند اصلی یا مدیر اصلی
create or replace function public.transfer_ownership(p_to uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'owner_only'; end if;
  if p_to = auth.uid() then raise exception 'bad_value'; end if;
  if not exists (select 1 from public.profiles where id = p_to and role = 'employee' and status = 'active' and not is_root) then
    raise exception 'not_found';
  end if;
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = p_to;
end $$;

-- واگذاری «مدیر اصلی»: فقط خود مدیر اصلی
create or replace function public.transfer_root(p_to uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_root() then raise exception 'forbidden'; end if;
  if p_to = auth.uid() then raise exception 'bad_value'; end if;
  if not exists (select 1 from public.profiles where id = p_to and role = 'employee' and status = 'active') then
    raise exception 'not_found';
  end if;
  update public.profiles set is_owner = false where id = p_to;
  update public.profiles set is_root = false where id = auth.uid();   -- اول خودش پایین می‌آید (نگهبان فقط تغییر ردیف خودش را اجازه می‌دهد)
  update public.profiles set is_root = true where id = p_to;
end $$;
revoke all on function public.transfer_root(uuid) from public, anon;
grant execute on function public.transfer_root(uuid) to authenticated;

-- ---------- کلیپ‌های شخصی کاربر (برش ویدیو در «صفحه‌ی من») ----------
create table if not exists public.user_clips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  page_id uuid not null references public.pages(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  start_s numeric not null check (start_s >= 0),
  end_s numeric not null check (end_s > start_s),
  created_at timestamptz not null default now()
);
create index if not exists user_clips_user_idx on public.user_clips(user_id, page_id);
alter table public.user_clips enable row level security;
drop policy if exists user_clips_sel on public.user_clips;
create policy user_clips_sel on public.user_clips for select using (user_id = auth.uid());
drop policy if exists user_clips_ins on public.user_clips;
create policy user_clips_ins on public.user_clips for insert with check (user_id = auth.uid());
drop policy if exists user_clips_upd on public.user_clips;
create policy user_clips_upd on public.user_clips for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists user_clips_del on public.user_clips;
create policy user_clips_del on public.user_clips for delete using (user_id = auth.uid());
grant select, insert, update, delete on public.user_clips to authenticated;
