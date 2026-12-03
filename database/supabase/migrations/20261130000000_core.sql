create schema if not exists private;

revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create function private.valid_time_zone(zone_name text)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from pg_catalog.pg_timezone_names where name = zone_name
  );
$$;

create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := old.created_at;
  new.updated_at := statement_timestamp();
  return new;
end;
$$;

create function private.touch_versioned_row()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := old.created_at;
  new.updated_at := statement_timestamp();
  new.version := old.version + 1;
  return new;
end;
$$;

create function private.keep_owned_id()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.user_id, new.id) is distinct from (old.user_id, old.id) then
    raise exception 'Record identity cannot be changed' using errcode = '23514';
  end if;
  return new;
end;
$$;

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or length(btrim(display_name)) between 1 and 120),
  time_zone text not null default 'UTC' check (private.valid_time_zone(time_zone)),
  onboarding_step smallint not null default 1 check (onboarding_step between 1 and 7),
  onboarding_completed_at timestamptz check (onboarding_completed_at is null or onboarding_step = 7),
  deletion_requested_at timestamptz,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function private.has_active_profile()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where user_id = (select auth.uid()) and deletion_requested_at is null
  );
$$;

-- Used only when installing the schema. The policy itself runs with the caller's identity.
create function private.enable_owner_security(
  relation regclass,
  allow_insert boolean default true,
  allow_update boolean default true,
  allow_delete boolean default false
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute format('alter table %s enable row level security', relation);
  execute format('revoke all on %s from public, anon, authenticated', relation);
  execute format('grant select on %s to authenticated', relation);
  execute format('grant all on %s to service_role', relation);

  if allow_insert then
    execute format('grant insert on %s to authenticated', relation);
  end if;
  if allow_update then
    execute format('grant update on %s to authenticated', relation);
  end if;
  if allow_delete then
    execute format('grant delete on %s to authenticated', relation);
  end if;

  execute format(
    'create policy owner_access on %s for all to authenticated
      using (user_id = (select auth.uid()) and (select private.has_active_profile()))
      with check (user_id = (select auth.uid()) and (select private.has_active_profile()))',
    relation
  );
end;
$$;

select private.enable_owner_security('public.profiles', false, false);
grant update (display_name, time_zone) on public.profiles to authenticated;

create table public.user_settings (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  weekly_review_email boolean not null default false,
  compact_density boolean not null default false,
  reduce_motion boolean not null default false,
  relationship_analysis_enabled boolean not null default false,
  ai_summaries_enabled boolean not null default false,
  analytics_opt_in boolean not null default false,
  dashboard_layout jsonb,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A bounded display configuration. Array order is the displayed card order.
  constraint dashboard_layout_card_keys check (
    dashboard_layout is null or (
      jsonb_typeof(dashboard_layout) = 'array'
      and dashboard_layout <@ '["life_map","metrics","insights","experiment","goals","weekly_review"]'::jsonb
    )
  )
);

create function private.validate_dashboard_layout()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if jsonb_typeof(new.dashboard_layout) = 'array' and exists (
    select 1 from jsonb_array_elements(new.dashboard_layout) as card(value)
    group by value having count(*) > 1
  ) then
    raise exception 'Dashboard cards must be distinct' using errcode = '23514';
  end if;
  return new;
end;
$$;

create table public.life_domains (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  key text not null check (key ~ '^[a-z][a-z0-9_]{0,63}$'),
  name text not null check (length(btrim(name)) between 1 and 120),
  enabled boolean not null default true,
  position smallint not null check (position >= 0),
  priority smallint not null default 2 check (priority between 1 and 3),
  weight numeric(6,3) not null default 1 check (weight >= 0 and weight < 'Infinity'::numeric),
  target_score numeric(5,2) check (target_score between 0 and 100),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  unique (user_id, key)
);

create index life_domains_display_idx on public.life_domains (user_id, enabled, position);

-- The same unit and bound rules apply to observed values and numeric targets.
create function private.valid_metric_number(
  kind text,
  value numeric,
  minimum numeric,
  maximum numeric
)
returns boolean
language sql immutable
set search_path = ''
as $$
  select value > '-Infinity'::numeric and value < 'Infinity'::numeric
    and (minimum is null or value >= minimum)
    and (maximum is null or value <= maximum)
    and case
      when kind = 'count' then value >= 0 and value = trunc(value)
      when kind = 'duration' then value >= 0
      when kind = 'percentage' then value between 0 and 100
      when kind = 'rating' then value between coalesce(minimum, 1) and coalesce(maximum, 10)
      else kind in ('numeric', 'currency')
    end;
$$;

create table public.metric_definitions (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  key text not null check (key ~ '^[a-z][a-z0-9_]{0,63}$'),
  name text not null check (length(btrim(name)) between 1 and 120),
  description text,
  domain_id uuid,
  value_kind text not null check (value_kind in (
    'numeric', 'duration', 'percentage', 'rating', 'boolean', 'currency', 'count'
  )),
  unit text not null check (length(btrim(unit)) between 1 and 32),
  cadence text not null check (cadence in ('daily', 'weekly', 'activity', 'event')),
  aggregation text not null default 'last' check (aggregation in (
    'average', 'sum', 'min', 'max', 'last', 'count', 'days_count'
  )),
  source_kind text not null default 'recorded' check (source_kind in ('recorded', 'activity_count', 'activity_duration')),
  activity_type text check (activity_type ~ '^[a-z][a-z0-9_]{0,63}$'),
  min_value numeric(18,6) check (min_value > '-Infinity'::numeric and min_value < 'Infinity'::numeric),
  max_value numeric(18,6) check (max_value > '-Infinity'::numeric and max_value < 'Infinity'::numeric),
  target_number numeric(18,6),
  target_boolean boolean,
  target_operator text check (target_operator in ('eq', 'gte', 'lte')),
  checkin_position smallint check (checkin_position >= 0),
  dashboard_position smallint check (dashboard_position >= 0),
  life_map_weight numeric(6,3) check (life_map_weight > 0 and life_map_weight < 'Infinity'::numeric),
  archived_at timestamptz,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  unique (user_id, key),
  unique (user_id, id, cadence),
  foreign key (user_id, domain_id) references public.life_domains (user_id, id)
    deferrable initially deferred,
  check (min_value <= max_value),
  check (
    (value_kind <> 'boolean' or (unit = 'boolean' and min_value is null and max_value is null
      and aggregation in ('last', 'count', 'days_count')))
    and (value_kind <> 'duration' or unit = 'minutes')
    and (value_kind <> 'percentage' or unit = 'percent')
    and (value_kind <> 'count' or unit = 'count')
    and (value_kind <> 'currency' or unit ~ '^[A-Z]{3}$')
    and (value_kind <> 'rating' or coalesce(min_value, 1) <= coalesce(max_value, 10))
  ),
  check (
    (source_kind = 'recorded' and activity_type is null)
    or (source_kind <> 'recorded' and activity_type is not null and cadence = 'daily'
      and ((source_kind = 'activity_count' and value_kind = 'count')
        or (source_kind = 'activity_duration' and value_kind = 'duration')))
  ),
  check (
    (target_operator is null and target_number is null and target_boolean is null)
    or (target_operator is not null and (
      (value_kind = 'boolean' and target_operator = 'eq' and target_boolean is not null and target_number is null)
      or (value_kind <> 'boolean' and target_boolean is null and target_number is not null
        and private.valid_metric_number(value_kind, target_number, min_value, max_value))
    ))
  ),
  check (checkin_position is null or (cadence = 'daily' and source_kind = 'recorded')),
  check (life_map_weight is null or domain_id is not null)
);

create index metric_definitions_domain_idx on public.metric_definitions (user_id, domain_id);

create function private.keep_metric_semantics()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.key, new.value_kind, new.unit, new.cadence, new.aggregation,
    new.source_kind, new.activity_type, new.min_value, new.max_value)
    is distinct from
    (old.key, old.value_kind, old.unit, old.cadence, old.aggregation,
    old.source_kind, old.activity_type, old.min_value, old.max_value) then
    raise exception 'Archive and replace the metric to change its measurement definition' using errcode = '23514';
  end if;
  return new;
end;
$$;

create table public.daily_checkins (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  local_date date not null check (isfinite(local_date)),
  time_zone text not null check (private.valid_time_zone(time_zone)),
  submitted_at timestamptz,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

create table public.journal_entries (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  local_date date not null check (isfinite(local_date)),
  time_zone text not null check (private.valid_time_zone(time_zone)),
  body text not null check (length(btrim(body)) between 1 and 50000),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index journal_entries_date_idx on public.journal_entries (user_id, local_date desc, id);

create table public.activity_logs (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  domain_id uuid,
  journal_entry_id uuid,
  activity_type text not null check (activity_type ~ '^[a-z][a-z0-9_]{0,63}$'),
  title text not null check (length(btrim(title)) between 1 and 240),
  local_date date not null check (isfinite(local_date)),
  time_zone text not null check (private.valid_time_zone(time_zone)),
  started_at timestamptz check (isfinite(started_at)),
  duration_minutes integer check (duration_minutes > 0),
  notes text,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, domain_id) references public.life_domains (user_id, id)
    deferrable initially deferred,
  foreign key (user_id, journal_entry_id) references public.journal_entries (user_id, id)
    on delete set null (journal_entry_id),
  check (started_at is null or (started_at at time zone time_zone)::date = local_date)
);

create index activity_logs_date_idx on public.activity_logs (user_id, local_date desc, started_at desc, id);
create index activity_logs_type_date_idx on public.activity_logs (user_id, activity_type, local_date);
create index activity_logs_domain_idx on public.activity_logs (user_id, domain_id);
create index activity_logs_journal_idx on public.activity_logs (user_id, journal_entry_id);

create table public.metric_readings (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  metric_id uuid not null,
  cadence text not null check (cadence in ('daily', 'weekly', 'activity', 'event')),
  local_date date not null check (isfinite(local_date)),
  time_zone text not null check (private.valid_time_zone(time_zone)),
  observed_at timestamptz check (isfinite(observed_at)),
  number_value numeric(18,6),
  boolean_value boolean,
  source text not null default 'manual' check (source in ('manual', 'checkin', 'journal', 'import')),
  checkin_on date,
  activity_id uuid,
  journal_entry_id uuid,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, metric_id, cadence) references public.metric_definitions (user_id, id, cadence)
    deferrable initially deferred,
  foreign key (user_id, checkin_on) references public.daily_checkins (user_id, local_date) on delete cascade,
  foreign key (user_id, activity_id) references public.activity_logs (user_id, id) on delete cascade,
  foreign key (user_id, journal_entry_id) references public.journal_entries (user_id, id) on delete set null (journal_entry_id),
  check (num_nonnulls(number_value, boolean_value) = 1),
  check (cadence <> 'weekly' or extract(isodow from local_date) = 1),
  check ((cadence = 'activity') = (activity_id is not null)),
  check (checkin_on is null or (cadence = 'daily' and checkin_on = local_date)),
  check (source <> 'checkin' or checkin_on is not null)
);

create unique index metric_readings_period_uidx on public.metric_readings (user_id, metric_id, local_date)
  where cadence in ('daily', 'weekly');
create unique index metric_readings_activity_uidx on public.metric_readings (user_id, metric_id, activity_id)
  where activity_id is not null;
create index metric_readings_series_idx on public.metric_readings (user_id, metric_id, local_date, id);
create index metric_readings_date_idx on public.metric_readings (user_id, local_date desc, id);
create index metric_readings_checkin_idx on public.metric_readings (user_id, checkin_on);
create index metric_readings_activity_idx on public.metric_readings (user_id, activity_id);
create index metric_readings_journal_idx on public.metric_readings (user_id, journal_entry_id);

create function private.validate_metric_reading()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  metric public.metric_definitions%rowtype;
begin
  if tg_op = 'UPDATE' and (new.metric_id, new.cadence) is distinct from (old.metric_id, old.cadence) then
    raise exception 'A reading cannot change its metric or cadence' using errcode = '23514';
  end if;

  select * into metric from public.metric_definitions
  where user_id = new.user_id and id = new.metric_id
  for share;

  if not found then
    raise exception 'Metric definition is unavailable' using errcode = '23503';
  end if;
  if metric.source_kind <> 'recorded' or (tg_op = 'INSERT' and metric.archived_at is not null) then
    raise exception 'Metric does not accept new recorded values' using errcode = '23514';
  end if;
  if (metric.value_kind = 'boolean' and new.boolean_value is null)
    or (metric.value_kind <> 'boolean' and (
      new.number_value is null
      or not private.valid_metric_number(metric.value_kind, new.number_value, metric.min_value, metric.max_value)
    ))
  then
    raise exception 'Reading does not match the metric type or range' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_versioned_row();
create trigger user_settings_validate_dashboard before insert or update of dashboard_layout on public.user_settings
  for each row execute function private.validate_dashboard_layout();
create trigger user_settings_touch before update on public.user_settings
  for each row execute function private.touch_versioned_row();
create trigger life_domains_keep_id before update of user_id, id on public.life_domains
  for each row execute function private.keep_owned_id();
create trigger life_domains_touch before update on public.life_domains
  for each row execute function private.touch_versioned_row();
create trigger metric_definitions_keep_id before update of user_id, id on public.metric_definitions
  for each row execute function private.keep_owned_id();
create trigger metric_definitions_keep_semantics before update on public.metric_definitions
  for each row execute function private.keep_metric_semantics();
create trigger metric_definitions_touch before update on public.metric_definitions
  for each row execute function private.touch_versioned_row();
create trigger daily_checkins_touch before update on public.daily_checkins
  for each row execute function private.touch_versioned_row();
create trigger journal_entries_keep_id before update of user_id, id on public.journal_entries
  for each row execute function private.keep_owned_id();
create trigger journal_entries_touch before update on public.journal_entries
  for each row execute function private.touch_versioned_row();
create trigger activity_logs_keep_id before update of user_id, id on public.activity_logs
  for each row execute function private.keep_owned_id();
create trigger activity_logs_touch before update on public.activity_logs
  for each row execute function private.touch_versioned_row();
create trigger metric_readings_keep_id before update of user_id, id on public.metric_readings
  for each row execute function private.keep_owned_id();
create trigger metric_readings_validate before insert or update of metric_id, cadence, number_value, boolean_value
  on public.metric_readings for each row execute function private.validate_metric_reading();
create trigger metric_readings_touch before update on public.metric_readings
  for each row execute function private.touch_versioned_row();

select private.enable_owner_security('public.user_settings', false);
select private.enable_owner_security('public.life_domains');
select private.enable_owner_security('public.metric_definitions');
select private.enable_owner_security('public.daily_checkins', true, false, true);
grant update (submitted_at) on public.daily_checkins to authenticated;
select private.enable_owner_security('public.journal_entries', true, true, true);
select private.enable_owner_security('public.activity_logs', true, true, true);
select private.enable_owner_security('public.metric_readings', true, true, true);

revoke all on function private.enable_owner_security(regclass, boolean, boolean, boolean) from public, anon, authenticated;
revoke all on function private.valid_time_zone(text) from public, anon;
grant execute on function private.valid_time_zone(text) to authenticated, service_role;
revoke all on function private.valid_metric_number(text, numeric, numeric, numeric) from public, anon;
grant execute on function private.valid_metric_number(text, numeric, numeric, numeric) to authenticated, service_role;
revoke all on function private.has_active_profile() from public, anon;
grant execute on function private.has_active_profile() to authenticated;
revoke all on function private.touch_updated_at(), private.touch_versioned_row(), private.keep_owned_id(),
  private.validate_dashboard_layout(), private.keep_metric_semantics(), private.validate_metric_reading()
  from public, anon, authenticated;

create function private.initialize_profile(account_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (account_id)
  on conflict (user_id) do nothing;
  if not found then
    return;
  end if;

  insert into public.user_settings (user_id) values (account_id);

  insert into public.life_domains (user_id, key, name, position)
  values
    (account_id, 'physical_health', 'Physical health', 0),
    (account_id, 'education', 'Education', 1),
    (account_id, 'career', 'Career', 2),
    (account_id, 'finances', 'Finances', 3),
    (account_id, 'relationships', 'Relationships', 4),
    (account_id, 'mental_wellbeing', 'Mental well-being', 5),
    (account_id, 'personal_growth', 'Personal growth', 6),
    (account_id, 'lifestyle', 'Lifestyle', 7);

  insert into public.metric_definitions (
    user_id, domain_id, key, name, value_kind, unit, cadence, aggregation,
    source_kind, activity_type, checkin_position, dashboard_position
  )
  select account_id, domain.id, seed.key, seed.name, seed.kind, seed.unit, 'daily',
    seed.aggregation, seed.source_kind, seed.activity_type,
    seed.checkin_position, seed.dashboard_position
  from (values
    ('mood', 'Mood', 'mental_wellbeing', 'rating', 'score', 'average', 'recorded', null, 0, null),
    ('energy', 'Energy', 'physical_health', 'rating', 'score', 'average', 'recorded', null, 1, 3),
    ('stress', 'Stress', 'mental_wellbeing', 'rating', 'score', 'average', 'recorded', null, 2, null),
    ('sleep_duration', 'Sleep duration', 'physical_health', 'duration', 'minutes', 'average', 'recorded', null, 3, 0),
    ('focused_work', 'Focused work', 'career', 'duration', 'minutes', 'sum', 'recorded', null, 4, 1),
    ('exercise', 'Exercise', 'physical_health', 'count', 'count', 'days_count', 'activity_count', 'workout', null, 2),
    ('screen_time', 'Screen time', 'lifestyle', 'duration', 'minutes', 'average', 'recorded', null, null, 4),
    ('social_time', 'Social activity', 'relationships', 'duration', 'minutes', 'sum', 'activity_duration', 'social', null, 5),
    ('sleep_quality', 'Sleep quality', 'physical_health', 'rating', 'score', 'average', 'recorded', null, null, null),
    ('productivity_satisfaction', 'Productivity satisfaction', 'career', 'rating', 'score', 'average', 'recorded', null, null, null)
  ) as seed(key, name, domain_key, kind, unit, aggregation, source_kind, activity_type, checkin_position, dashboard_position)
  join public.life_domains as domain
    on domain.user_id = account_id and domain.key = seed.domain_key;
end;
$$;

create function private.initialize_auth_profile()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.initialize_profile(new.id);
  return new;
end;
$$;

revoke all on function private.initialize_profile(uuid), private.initialize_auth_profile()
  from public, anon, authenticated;

create trigger lifeos_initialize_auth_profile after insert on auth.users
  for each row execute function private.initialize_auth_profile();

do $$
declare
  account_id uuid;
begin
  for account_id in select id from auth.users loop
    perform private.initialize_profile(account_id);
  end loop;
end;
$$;

-- A partial patch keyed by metric UUID. JSON null clears a value.
create function public.save_daily_checkin(
  p_local_date date,
  p_time_zone text,
  p_readings jsonb,
  p_expected_version bigint default null
)
returns public.daily_checkins
language plpgsql
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  saved public.daily_checkins%rowtype;
  metric public.metric_definitions%rowtype;
  reading record;
begin
  perform 1 from public.profiles
  where user_id = owner_id and deletion_requested_at is null
  for share;
  if not found then
    raise exception 'An active profile is required' using errcode = '42501';
  end if;
  if p_local_date is null or not isfinite(p_local_date) or not private.valid_time_zone(p_time_zone)
    or jsonb_typeof(p_readings) is distinct from 'object' then
    raise exception 'A date, time zone, and a readings object are required' using errcode = '22023';
  end if;

  if p_expected_version is null then
    insert into public.daily_checkins (user_id, local_date, time_zone, submitted_at)
    values (owner_id, p_local_date, p_time_zone, statement_timestamp())
    on conflict (user_id, local_date) do nothing
    returning * into saved;
  else
    update public.daily_checkins
    set submitted_at = statement_timestamp()
    where user_id = owner_id and local_date = p_local_date and version = p_expected_version
    returning * into saved;
  end if;

  if not found then
    raise exception 'Check-in changed. Reload it and retry' using errcode = '40001';
  end if;

  for reading in select key, value from jsonb_each(p_readings) order by key loop
    select * into metric from public.metric_definitions
    where user_id = owner_id and id = reading.key::uuid
      and archived_at is null and checkin_position is not null
    for share;

    if not found then
      raise exception 'Metric is unavailable for this check-in' using errcode = '22023';
    end if;

    if jsonb_typeof(reading.value) = 'null' then
      delete from public.metric_readings
      where user_id = owner_id and metric_id = metric.id and local_date = saved.local_date;
    else
      if jsonb_typeof(reading.value) not in ('number', 'boolean') then
        raise exception 'A check-in value must be a number, boolean, or null' using errcode = '22023';
      end if;

      insert into public.metric_readings (
        user_id, metric_id, cadence, local_date, time_zone, number_value, boolean_value, source, checkin_on
      )
      values (
        owner_id, metric.id, 'daily', saved.local_date, saved.time_zone,
        case when jsonb_typeof(reading.value) = 'number' then reading.value::numeric end,
        case when jsonb_typeof(reading.value) = 'boolean' then reading.value::boolean end,
        'checkin', saved.local_date
      )
      on conflict (user_id, metric_id, local_date) where cadence in ('daily', 'weekly')
      do update set
        number_value = excluded.number_value,
        boolean_value = excluded.boolean_value,
        source = excluded.source,
        checkin_on = excluded.checkin_on;
    end if;
  end loop;
  return saved;
end;
$$;

revoke all on function public.save_daily_checkin(date, text, jsonb, bigint) from public, anon;
grant execute on function public.save_daily_checkin(date, text, jsonb, bigint) to authenticated;

create view public.metric_series with (security_invoker = true) as
select user_id, metric_id, cadence, local_date, id as reading_id, number_value, boolean_value
from public.metric_readings
union all
select metric.user_id, metric.id, metric.cadence, activity.local_date, null::uuid,
  case metric.source_kind
    when 'activity_count' then count(*)::numeric
    when 'activity_duration' then sum(activity.duration_minutes)::numeric
  end,
  null::boolean
from public.metric_definitions as metric
join public.activity_logs as activity
  on activity.user_id = metric.user_id and activity.activity_type = metric.activity_type
where metric.source_kind in ('activity_count', 'activity_duration')
group by metric.user_id, metric.id, activity.local_date
having metric.source_kind = 'activity_count' or count(activity.duration_minutes) > 0;

revoke all on public.metric_series from public, anon, authenticated;
grant select on public.metric_series to authenticated, service_role;
