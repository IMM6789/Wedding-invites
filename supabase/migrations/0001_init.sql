-- Wedding Week Invites: schema and row-level security.
-- The app runs each request in a transaction as the role app_user, with
-- app.account_id (hosts) or app.guest_token (guests) set. System work (login,
-- the send queue, webhooks) runs as the connecting role, which owns the tables.

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_user') then
    create role app_user nologin;
  end if;
end $$;
do $$ begin
  execute format('grant app_user to %I', current_user);
exception when others then null;
end $$;

-- Accounts and login -------------------------------------------------------

create table accounts (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^\+\d{8,15}$'),
  created_at timestamptz not null default now()
);

create table login_codes (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index login_codes_phone on login_codes (phone, created_at desc);

create table sessions (
  token_hash text primary key,
  account_id uuid not null references accounts on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- Weddings -----------------------------------------------------------------

create table weddings (
  id uuid primary key default gen_random_uuid(),
  couple text not null check (length(couple) between 1 and 120),
  rsvp_deadline date not null,
  greeting_style text not null default 'warm' check (greeting_style in ('islamic', 'formal', 'warm')),
  owner_id uuid not null references accounts,
  created_at timestamptz not null default now()
);

create table functions (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references weddings on delete cascade,
  name text not null check (length(name) between 1 and 80),
  date date,
  time text not null default '' check (time = '' or time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  venue text not null default '' check (length(venue) <= 200),
  dress_code text not null default '' check (length(dress_code) <= 120),
  kind text not null default 'invite' check (kind in ('invite', 'announcement')),
  tone text not null default 'warm' check (tone in ('islamic', 'formal', 'warm')),
  created_at timestamptz not null default now()
);
create index functions_wedding on functions (wedding_id);

create table sides (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references weddings on delete cascade,
  name text not null check (length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (wedding_id, id)
);

create table quotas (
  side_id uuid not null references sides on delete cascade,
  function_id uuid not null references functions on delete cascade,
  seats int not null check (seats >= 0),
  primary key (side_id, function_id)
);

create table side_admins (
  side_id uuid not null references sides on delete cascade,
  phone text not null check (phone ~ '^\+\d{8,15}$'),
  created_at timestamptz not null default now(),
  primary key (side_id, phone)
);
create index side_admins_phone on side_admins (phone);

create table households (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references weddings on delete cascade,
  side_id uuid not null,
  name text not null check (length(name) between 1 and 120),
  phone text not null check (phone ~ '^\+\d{8,15}$'),
  size int not null check (size between 1 and 30),
  rsvp_token text not null unique check (length(rsvp_token) >= 20),
  dietary_note text not null default '' check (length(dietary_note) <= 500),
  created_at timestamptz not null default now(),
  foreign key (wedding_id, side_id) references sides (wedding_id, id),
  unique (wedding_id, phone)
);
create index households_side on households (side_id);

-- Another side that also has this household on its list (a duplicate). The household keeps
-- one combined invite; its seats count against households.side_id, the side that added it first.
create table household_listings (
  household_id uuid not null references households on delete cascade,
  side_id uuid not null references sides on delete cascade,
  created_at timestamptz not null default now(),
  primary key (household_id, side_id)
);

create table invitations (
  household_id uuid not null references households on delete cascade,
  function_id uuid not null references functions on delete cascade,
  seats int not null check (seats >= 1),
  primary key (household_id, function_id)
);
create index invitations_function on invitations (function_id);

create table rsvps (
  household_id uuid not null,
  function_id uuid not null,
  attending boolean not null,
  count int not null check (count >= 0),
  updated_at timestamptz not null default now(),
  updated_by text not null check (updated_by in ('guest', 'host')),
  primary key (household_id, function_id),
  foreign key (household_id, function_id) references invitations on delete cascade,
  check ((attending and count >= 1) or (not attending and count = 0))
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid references weddings on delete cascade,
  household_id uuid references households on delete set null,
  phone text not null,
  kind text not null check (kind in ('invite', 'invite_update', 'reminder', 'change_notice', 'login_code')),
  template text not null,
  params jsonb not null default '[]',
  covers jsonb,
  status text not null default 'queued' check (status in ('queued', 'sent', 'delivered', 'read', 'failed')),
  attempts int not null default 0,
  provider_id text,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  failed_at timestamptz
);
create index messages_queued on messages (created_at) where status = 'queued';
create index messages_sent_at on messages (sent_at);
create index messages_household on messages (household_id);
create index messages_wedding on messages (wedding_id);
create unique index messages_provider on messages (provider_id) where provider_id is not null;

-- Integrity triggers -------------------------------------------------------

create function invitations_check() returns trigger language plpgsql security definer set search_path = public as $$
declare h households; f functions;
begin
  select * into h from households where id = new.household_id;
  select * into f from functions where id = new.function_id;
  if f.wedding_id <> h.wedding_id then raise exception 'Function belongs to another wedding'; end if;
  if f.kind <> 'invite' then raise exception 'Announcements have no invitations'; end if;
  if new.seats > h.size then raise exception 'Seats exceed the household size'; end if;
  return new;
end $$;
create trigger invitations_check before insert or update on invitations for each row execute function invitations_check();

create function rsvps_check() returns trigger language plpgsql security definer set search_path = public as $$
declare s int;
begin
  select seats into s from invitations where household_id = new.household_id and function_id = new.function_id;
  if new.count > s then raise exception 'More people than seats'; end if;
  return new;
end $$;
create trigger rsvps_check before insert or update on rsvps for each row execute function rsvps_check();

-- Row-level security helpers -----------------------------------------------

create function app_account() returns uuid language sql stable as $$
  select nullif(current_setting('app.account_id', true), '')::uuid
$$;

create function app_guest_token() returns text language sql stable as $$
  select nullif(current_setting('app.guest_token', true), '')
$$;

create function app_is_owner(w uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from weddings where id = w and owner_id = app_account())
$$;

create function app_admin_side_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  select sa.side_id from side_admins sa join accounts a on a.phone = sa.phone where a.id = app_account()
$$;

create function app_is_member(w uuid) returns boolean language sql stable security definer set search_path = public as $$
  select app_is_owner(w) or exists (select 1 from sides where wedding_id = w and id in (select app_admin_side_ids()))
$$;

create function app_side_wedding(s uuid) returns uuid language sql stable security definer set search_path = public as $$
  select wedding_id from sides where id = s
$$;

create function app_household_wedding(h uuid) returns uuid language sql stable security definer set search_path = public as $$
  select wedding_id from households where id = h
$$;

create function app_can_manage_household(h uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from households x
    where x.id = h and (
      app_is_owner(x.wedding_id)
      or x.side_id in (select app_admin_side_ids())
      or exists (select 1 from household_listings l where l.household_id = x.id and l.side_id in (select app_admin_side_ids()))
    )
  )
$$;

create function app_guest_household() returns uuid language sql stable security definer set search_path = public as $$
  select id from households where rsvp_token = app_guest_token()
$$;

create function app_guest_wedding() returns uuid language sql stable security definer set search_path = public as $$
  select wedding_id from households where rsvp_token = app_guest_token()
$$;

-- Guests can edit until the end of the deadline day in Johannesburg (UTC+2, no daylight saving).
create function app_guest_can_edit() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select now() < ((w.rsvp_deadline + 1)::timestamp at time zone 'UTC') - interval '2 hours'
    from households h join weddings w on w.id = h.wedding_id
    where h.rsvp_token = app_guest_token()
  ), false)
$$;

-- Guests may only change their dietary note on the household row.
create function households_guest_guard() returns trigger language plpgsql as $$
begin
  if app_guest_token() is not null and app_account() is null and
     (new.name, new.phone, new.size, new.side_id, new.rsvp_token, new.wedding_id) is distinct from
     (old.name, old.phone, old.size, old.side_id, old.rsvp_token, old.wedding_id) then
    raise exception 'Guests can only change their note';
  end if;
  return new;
end $$;
create trigger households_guest_guard before update on households for each row execute function households_guest_guard();

-- Policies -----------------------------------------------------------------

alter table accounts enable row level security;
alter table login_codes enable row level security;
alter table sessions enable row level security;
alter table weddings enable row level security;
alter table functions enable row level security;
alter table sides enable row level security;
alter table quotas enable row level security;
alter table side_admins enable row level security;
alter table households enable row level security;
alter table household_listings enable row level security;
alter table invitations enable row level security;
alter table rsvps enable row level security;
alter table messages enable row level security;
-- accounts, login_codes and sessions have no policies: only system code can touch them.

create policy weddings_select on weddings for select to app_user
  using (app_is_member(id) or id = app_guest_wedding());
create policy weddings_insert on weddings for insert to app_user with check (owner_id = app_account());
create policy weddings_update on weddings for update to app_user using (app_is_owner(id)) with check (app_is_owner(id));
create policy weddings_delete on weddings for delete to app_user using (app_is_owner(id));

create policy functions_select on functions for select to app_user using (
  app_is_member(wedding_id)
  or (wedding_id = app_guest_wedding() and (
    kind = 'announcement'
    or exists (select 1 from invitations i where i.function_id = functions.id and i.household_id = app_guest_household())
  ))
);
create policy functions_write on functions for all to app_user
  using (app_is_owner(wedding_id)) with check (app_is_owner(wedding_id));

create policy sides_select on sides for select to app_user using (app_is_member(wedding_id));
create policy sides_write on sides for all to app_user
  using (app_is_owner(wedding_id)) with check (app_is_owner(wedding_id));

create policy quotas_select on quotas for select to app_user using (app_is_member(app_side_wedding(side_id)));
create policy quotas_write on quotas for all to app_user
  using (app_is_owner(app_side_wedding(side_id))) with check (app_is_owner(app_side_wedding(side_id)));

create policy side_admins_select on side_admins for select to app_user
  using (app_is_owner(app_side_wedding(side_id)) or side_id in (select app_admin_side_ids()));
create policy side_admins_write on side_admins for all to app_user
  using (app_is_owner(app_side_wedding(side_id))) with check (app_is_owner(app_side_wedding(side_id)));

create policy households_select on households for select to app_user
  using (app_can_manage_household(id) or id = app_guest_household());
create policy households_insert on households for insert to app_user
  with check (app_is_owner(wedding_id) or side_id in (select app_admin_side_ids()));
create policy households_update on households for update to app_user
  using (app_can_manage_household(id) or (id = app_guest_household() and app_guest_can_edit()));
-- Only the side that owns a household (or the wedding owner) can delete it.
create policy households_delete on households for delete to app_user
  using (app_is_owner(wedding_id) or side_id in (select app_admin_side_ids()));

create policy listings_select on household_listings for select to app_user using (app_can_manage_household(household_id));
create policy listings_write on household_listings for all to app_user
  using (app_is_owner(app_household_wedding(household_id)) or side_id in (select app_admin_side_ids()))
  with check (
    app_side_wedding(side_id) = app_household_wedding(household_id)
    and (app_is_owner(app_household_wedding(household_id)) or side_id in (select app_admin_side_ids()))
  );

create policy invitations_select on invitations for select to app_user
  using (app_can_manage_household(household_id) or household_id = app_guest_household());
create policy invitations_write on invitations for all to app_user
  using (app_can_manage_household(household_id)) with check (app_can_manage_household(household_id));

create policy rsvps_select on rsvps for select to app_user
  using (app_can_manage_household(household_id) or household_id = app_guest_household());
create policy rsvps_insert on rsvps for insert to app_user with check (
  (app_can_manage_household(household_id) and updated_by = 'host')
  or (household_id = app_guest_household() and app_guest_can_edit() and updated_by = 'guest')
);
create policy rsvps_update on rsvps for update to app_user
  using (app_can_manage_household(household_id) or (household_id = app_guest_household() and app_guest_can_edit()))
  with check (
    (app_can_manage_household(household_id) and updated_by = 'host')
    or (household_id = app_guest_household() and app_guest_can_edit() and updated_by = 'guest')
  );
create policy rsvps_delete on rsvps for delete to app_user using (app_can_manage_household(household_id));

create policy messages_select on messages for select to app_user using (app_can_manage_household(household_id));
create policy messages_insert on messages for insert to app_user
  with check (app_can_manage_household(household_id) and status = 'queued' and kind <> 'login_code');

grant usage on schema public to app_user;
grant select, insert, update, delete on weddings, functions, sides, quotas, side_admins, households,
  household_listings, invitations, rsvps to app_user;
grant select, insert on messages to app_user;
