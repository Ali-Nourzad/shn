-- ثبت تغییرات برای همگام‌سازی از راه سطل S3
create table if not exists public.__changes (seq bigserial primary key, tbl text not null, op text not null, data jsonb not null);
revoke all on public.__changes from anon, authenticated, public;
create or replace function public.__cap() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into public.__changes (tbl, op, data) values (tg_table_schema || '.' || tg_table_name, 'D', to_jsonb(old));
    return old;
  end if;
  insert into public.__changes (tbl, op, data) values (tg_table_schema || '.' || tg_table_name, 'U', to_jsonb(new));
  return new;
end $$;
revoke all on function public.__cap() from public;
do $$
declare r record;
begin
  for r in select table_schema s, table_name t from information_schema.tables
    where table_type = 'BASE TABLE' and ((table_schema = 'public' and table_name not like '\_\_%') or (table_schema = 'auth' and table_name in ('users','identities')) or (table_schema = 'storage' and table_name in ('buckets','objects')))
  loop
    execute format('drop trigger if exists __cap on %I.%I', r.s, r.t);
    execute format('create trigger __cap after insert or update or delete on %I.%I for each row execute function public.__cap()', r.s, r.t);
  end loop;
end $$;
