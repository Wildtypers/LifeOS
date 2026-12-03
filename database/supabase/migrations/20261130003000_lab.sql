create table public.experiments (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  question text not null check (btrim(question) <> ''),
  hypothesis text,
  design text check (design in ('baseline_intervention', 'alternating_conditions', 'before_after')),
  status text not null default 'draft'
    check (status in ('draft', 'active', 'completed', 'archived')),
  starts_on date check (isfinite(starts_on)),
  ends_on date check (isfinite(ends_on)),
  time_zone text not null default 'UTC' check (private.valid_time_zone(time_zone)),
  activated_at timestamptz,
  completed_at timestamptz,
  archived_at timestamptz,
  repeat_of_id uuid,
  recommendation_id uuid,
  analysis_version text check (btrim(analysis_version) <> ''),
  conclusion_notes text,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, repeat_of_id) references public.experiments (user_id, id)
    on delete set null (repeat_of_id) deferrable initially deferred,
  foreign key (user_id, recommendation_id) references public.saved_recommendations (user_id, id)
    on delete set null (recommendation_id) deferrable initially deferred,
  check (starts_on <= ends_on),
  check (repeat_of_id <> id)
);

create index experiments_user_status_idx on public.experiments (user_id, status, starts_on);
create index experiments_repeat_of_idx
  on public.experiments (user_id, repeat_of_id) where repeat_of_id is not null;
create index experiments_recommendation_idx
  on public.experiments (user_id, recommendation_id) where recommendation_id is not null;

create table public.experiment_conditions (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  experiment_id uuid not null,
  name text not null check (btrim(name) <> ''),
  instructions text,
  position integer not null check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  unique (user_id, experiment_id, id),
  unique (user_id, experiment_id, position) deferrable initially deferred,
  foreign key (user_id, experiment_id) references public.experiments (user_id, id)
    on delete cascade deferrable initially deferred
);

create table public.experiment_metrics (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  experiment_id uuid not null,
  metric_id uuid not null,
  role text not null check (role in ('primary', 'secondary')),
  aggregation text not null
    check (aggregation in ('average', 'sum', 'min', 'max', 'last', 'count', 'days_count')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, experiment_id, metric_id),
  foreign key (user_id, experiment_id) references public.experiments (user_id, id)
    on delete cascade deferrable initially deferred,
  foreign key (user_id, metric_id) references public.metric_definitions (user_id, id)
    on delete no action deferrable initially deferred
);

create unique index experiment_metrics_primary_uidx
  on public.experiment_metrics (user_id, experiment_id) where role = 'primary';
create index experiment_metrics_user_metric_idx on public.experiment_metrics (user_id, metric_id);

create table public.experiment_sessions (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  experiment_id uuid not null,
  condition_id uuid not null,
  scheduled_on date not null check (isfinite(scheduled_on)),
  scheduled_at timestamptz check (isfinite(scheduled_at)),
  due_at timestamptz check (isfinite(due_at)),
  disposition text not null default 'scheduled'
    check (disposition in ('scheduled', 'skipped', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  unique (user_id, experiment_id, id),
  foreign key (user_id, experiment_id) references public.experiments (user_id, id)
    on delete cascade deferrable initially deferred,
  foreign key (user_id, experiment_id, condition_id)
    references public.experiment_conditions (user_id, experiment_id, id)
    on delete no action deferrable initially deferred,
  check (scheduled_at <= due_at)
);

create index experiment_sessions_schedule_idx
  on public.experiment_sessions (user_id, experiment_id, scheduled_on, scheduled_at);
create index experiment_sessions_condition_idx
  on public.experiment_sessions (user_id, experiment_id, condition_id);

-- The planned outcome day is part of the reading reference, even if it differs from the session day.
create unique index metric_readings_experiment_reference_uidx
  on public.metric_readings (user_id, metric_id, id, local_date);

create table public.experiment_measurements (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  experiment_id uuid not null,
  session_id uuid not null,
  metric_id uuid not null,
  expected_on date not null check (isfinite(expected_on)),
  reading_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, experiment_id, session_id, metric_id),
  foreign key (user_id, experiment_id, session_id)
    references public.experiment_sessions (user_id, experiment_id, id)
    on delete cascade deferrable initially deferred,
  foreign key (user_id, experiment_id, metric_id)
    references public.experiment_metrics (user_id, experiment_id, metric_id)
    on delete cascade deferrable initially deferred,
  foreign key (user_id, metric_id, reading_id, expected_on)
    references public.metric_readings (user_id, metric_id, id, local_date)
    on delete set null (reading_id) deferrable initially deferred
);

create unique index experiment_measurements_reading_once_uidx
  on public.experiment_measurements (user_id, experiment_id, metric_id, reading_id)
  where reading_id is not null;
create index experiment_measurements_metric_idx
  on public.experiment_measurements (user_id, experiment_id, metric_id);
create index experiment_measurements_reading_idx
  on public.experiment_measurements (user_id, metric_id, reading_id)
  where reading_id is not null;

create function private.guard_experiment() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' or new.activated_at is not null or new.completed_at is not null
        or new.archived_at is not null then
      raise exception 'An experiment must start as a draft.' using errcode = '23514';
    end if;
    return new;
  end if;

  if (new.user_id, new.id, new.created_at, new.version, new.activated_at, new.completed_at, new.archived_at)
      is distinct from
      (old.user_id, old.id, old.created_at, old.version, old.activated_at, old.completed_at, old.archived_at) then
    raise exception 'Experiment identity, version and lifecycle timestamps are managed by the database.'
      using errcode = '23514';
  end if;

  if old.status <> 'draft' and (
      (new.title, new.question, new.hypothesis, new.design, new.starts_on, new.ends_on, new.time_zone)
        is distinct from
      (old.title, old.question, old.hypothesis, old.design, old.starts_on, old.ends_on, old.time_zone)
      or (new.repeat_of_id is not null and new.repeat_of_id is distinct from old.repeat_of_id)
      or (new.recommendation_id is not null and new.recommendation_id is distinct from old.recommendation_id)
  ) then
    raise exception 'The experiment protocol is frozen after leaving draft.' using errcode = '23514';
  end if;

  if new.status = old.status then
    return new;
  end if;

  if old.status = 'draft' and new.status = 'active' then
    if new.design is null or nullif(btrim(new.hypothesis), '') is null
        or new.starts_on is null or new.ends_on is null then
      raise exception 'Set the experiment hypothesis, design and date range before launch.'
        using errcode = '23514';
    end if;

    -- Authenticated callers cannot build the measurement grid directly.
    if not exists (
      select 1 from public.experiment_measurements
      where user_id = new.user_id and experiment_id = new.id
    ) or exists (
      select 1
      from public.experiment_sessions as session
      join public.experiment_metrics as metric using (user_id, experiment_id)
      where session.user_id = new.user_id and session.experiment_id = new.id
        and not exists (
          select 1 from public.experiment_measurements as measurement
          where measurement.user_id = session.user_id and measurement.experiment_id = session.experiment_id
            and measurement.session_id = session.id and measurement.metric_id = metric.metric_id
        )
    ) then
      raise exception 'Use launch_experiment to plan the assignments and measurements before activation.'
        using errcode = '23514';
    end if;
    new.activated_at := clock_timestamp();
  elsif old.status = 'active' and new.status = 'completed' then
    new.completed_at := clock_timestamp();
  elsif old.status in ('draft', 'active', 'completed') and new.status = 'archived' then
    new.archived_at := clock_timestamp();
  else
    raise exception 'Invalid experiment status transition.' using errcode = '23514';
  end if;

  return new;
end;
$$;

create function private.guard_experiment_protocol() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  experiment_owner uuid;
  target_experiment uuid;
  experiment_status text;
begin
  if tg_op = 'DELETE' then
    experiment_owner := old.user_id;
    target_experiment := old.experiment_id;
    if not exists (select 1 from public.profiles where user_id = experiment_owner) then
      return old;
    end if;
  else
    experiment_owner := new.user_id;
    target_experiment := new.experiment_id;
    if tg_op = 'UPDATE' then
      if (new.user_id, new.experiment_id, new.created_at)
          is distinct from (old.user_id, old.experiment_id, old.created_at) then
        raise exception 'The experiment protocol row identity cannot change.' using errcode = '23514';
      end if;
      if tg_table_name = 'experiment_metrics' then
        if new.metric_id is distinct from old.metric_id then
          raise exception 'The experiment metric identity cannot change.' using errcode = '23514';
        end if;
      elsif new.id is distinct from old.id then
        raise exception 'The experiment protocol row identity cannot change.' using errcode = '23514';
      end if;
    end if;
  end if;

  -- A write also forces stale repeatable-read transactions to retry after protocol changes.
  update public.experiments
  set title = title
  where user_id = experiment_owner and id = target_experiment
  returning status into experiment_status;

  if tg_op = 'DELETE' and experiment_status is null then
    return old;
  end if;
  if experiment_status = 'draft' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_table_name = 'experiment_sessions' and tg_op = 'UPDATE' and experiment_status = 'active' then
    if (new.condition_id, new.scheduled_on, new.scheduled_at, new.due_at)
        is not distinct from (old.condition_id, old.scheduled_on, old.scheduled_at, old.due_at) then
      if new.disposition <> 'scheduled' and exists (
        select 1 from public.experiment_measurements
        where user_id = old.user_id and experiment_id = old.experiment_id
          and session_id = old.id and reading_id is not null
      ) then
        raise exception 'Unlink the readings before skipping or cancelling this session.' using errcode = '23514';
      end if;
      return new;
    end if;
  end if;

  raise exception 'The experiment protocol can only be changed in a draft.' using errcode = '23514';
end;
$$;

create function private.guard_experiment_measurement() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  experiment_status text;
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.profiles where user_id = old.user_id) or not exists (
      select 1 from public.experiments where user_id = old.user_id and id = old.experiment_id
    ) then
      return old;
    end if;
    raise exception 'Measurement slots are managed by launch_experiment.' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    if new.reading_id is null and exists (
      select 1 from public.experiments
      where user_id = new.user_id and id = new.experiment_id and status = 'draft'
    ) then
      return new;
    end if;
    raise exception 'Measurement slots are planned in a draft before launch.' using errcode = '23514';
  end if;

  if (new.user_id, new.experiment_id, new.session_id, new.metric_id, new.expected_on, new.created_at)
      is distinct from
      (old.user_id, old.experiment_id, old.session_id, old.metric_id, old.expected_on, old.created_at) then
    raise exception 'The planned measurement slot cannot be changed.' using errcode = '23514';
  end if;

  if new.reading_id is null or new.reading_id is not distinct from old.reading_id then
    return new;
  end if;

  update public.experiments
  set title = title
  where user_id = new.user_id and id = new.experiment_id
  returning status into experiment_status;

  if experiment_status is null or experiment_status not in ('active', 'completed') or not exists (
    select 1 from public.experiment_sessions
    where user_id = new.user_id and experiment_id = new.experiment_id
      and id = new.session_id and disposition = 'scheduled'
  ) then
    raise exception 'A reading requires a scheduled session in an active or completed experiment.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger experiments_guard before insert or update on public.experiments
  for each row execute function private.guard_experiment();
create trigger experiments_touch_version before update on public.experiments
  for each row execute function private.touch_versioned_row();

create trigger experiment_conditions_guard before insert or update or delete on public.experiment_conditions
  for each row execute function private.guard_experiment_protocol();
create trigger experiment_metrics_guard before insert or update or delete on public.experiment_metrics
  for each row execute function private.guard_experiment_protocol();
create trigger experiment_sessions_guard before insert or update or delete on public.experiment_sessions
  for each row execute function private.guard_experiment_protocol();
create trigger experiment_measurements_guard before insert or update or delete on public.experiment_measurements
  for each row execute function private.guard_experiment_measurement();

create trigger experiment_conditions_touch_updated_at before update on public.experiment_conditions
  for each row execute function private.touch_updated_at();
create trigger experiment_metrics_touch_updated_at before update on public.experiment_metrics
  for each row execute function private.touch_updated_at();
create trigger experiment_sessions_touch_updated_at before update on public.experiment_sessions
  for each row execute function private.touch_updated_at();
create trigger experiment_measurements_touch_updated_at before update on public.experiment_measurements
  for each row execute function private.touch_updated_at();

select private.enable_owner_security('public.experiments'::regclass);
select private.enable_owner_security('public.experiment_conditions'::regclass, true, true, true);
select private.enable_owner_security('public.experiment_metrics'::regclass, true, true, true);
select private.enable_owner_security('public.experiment_sessions'::regclass, true, true, true);
select private.enable_owner_security('public.experiment_measurements'::regclass, false, true, false);

revoke update on public.experiment_measurements from authenticated;
grant update (reading_id) on public.experiment_measurements to authenticated;

create function public.launch_experiment(
  p_experiment_id uuid,
  p_measurement_dates jsonb default '[]'::jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  experiment_owner uuid := auth.uid();
  draft public.experiments%rowtype;
begin
  -- Match the owner policy and serialize against an in-progress account deletion request.
  if experiment_owner is null or not exists (
    select 1 from public.profiles
    where user_id = experiment_owner and deletion_requested_at is null
    for share
  ) then
    raise exception 'An active profile is required to launch an experiment.' using errcode = '42501';
  end if;

  select * into draft from public.experiments
    where user_id = experiment_owner and id = p_experiment_id
    for update;

  if not found or draft.status <> 'draft' then
    raise exception 'The experiment draft is unavailable.' using errcode = '22023';
  end if;

  if draft.starts_on is null or draft.ends_on is null or draft.design is null
      or nullif(btrim(draft.hypothesis), '') is null then
    raise exception 'Set the experiment hypothesis, design and date range before launch.'
      using errcode = '23514';
  end if;

  if (
    select count(*) from public.experiment_conditions
    where user_id = experiment_owner and experiment_id = draft.id
  ) < 2 or exists (
    select 1 from public.experiment_conditions as condition
    where condition.user_id = experiment_owner and condition.experiment_id = draft.id
      and not exists (
        select 1 from public.experiment_sessions as session
        where session.user_id = condition.user_id and session.experiment_id = condition.experiment_id
          and session.condition_id = condition.id
      )
  ) then
    raise exception 'Schedule at least one session for each of at least two conditions.'
      using errcode = '23514';
  end if;

  if exists (
    select 1 from public.experiment_sessions as session
    where session.user_id = experiment_owner and session.experiment_id = draft.id
      and (
        session.disposition <> 'scheduled'
        or session.scheduled_on not between draft.starts_on and draft.ends_on
        or (session.scheduled_at at time zone draft.time_zone)::date <> session.scheduled_on
        or (session.due_at at time zone draft.time_zone)::date < session.scheduled_on
      )
  ) then
    raise exception 'Each session must be scheduled within the experiment dates and use its local scheduled day.'
      using errcode = '23514';
  end if;

  perform definition.id from public.metric_definitions as definition
    join public.experiment_metrics as metric
      on metric.user_id = definition.user_id and metric.metric_id = definition.id
    where metric.user_id = experiment_owner and metric.experiment_id = draft.id
    order by definition.id for share of definition;

  if not exists (
    select 1 from public.experiment_metrics
    where user_id = experiment_owner and experiment_id = draft.id and role = 'primary'
  ) or exists (
    select 1 from public.experiment_metrics as metric
    left join public.metric_definitions as definition
      on definition.user_id = metric.user_id and definition.id = metric.metric_id
    where metric.user_id = experiment_owner and metric.experiment_id = draft.id
      and (
        definition.id is null or definition.archived_at is not null or definition.source_kind <> 'recorded'
        or (definition.value_kind = 'boolean' and metric.aggregation not in ('last', 'count', 'days_count'))
      )
  ) then
    raise exception 'Choose current recorded metrics and designate exactly one primary outcome.'
      using errcode = '23514';
  end if;

  if p_measurement_dates is null or jsonb_typeof(p_measurement_dates) <> 'array' then
    raise exception 'Measurement dates must be a JSON array.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_measurement_dates) as planned(session_id uuid, metric_id uuid, expected_on date)
    left join public.experiment_sessions as session
      on session.user_id = experiment_owner and session.experiment_id = draft.id and session.id = planned.session_id
    left join public.experiment_metrics as metric
      on metric.user_id = experiment_owner and metric.experiment_id = draft.id and metric.metric_id = planned.metric_id
    where session.id is null or metric.metric_id is null or planned.expected_on is null
      or not isfinite(planned.expected_on)
  ) or exists (
    select 1
    from jsonb_to_recordset(p_measurement_dates) as planned(session_id uuid, metric_id uuid, expected_on date)
    group by planned.session_id, planned.metric_id having count(*) > 1
  ) then
    raise exception 'Supply at most one valid expected date per planned session and outcome.'
      using errcode = '22023';
  end if;

  insert into public.experiment_measurements (user_id, experiment_id, session_id, metric_id, expected_on)
  select session.user_id, session.experiment_id, session.id, metric.metric_id,
    coalesce(planned.expected_on, case
      when definition.cadence = 'weekly' then date_trunc('week', session.scheduled_on::timestamp)::date
      else session.scheduled_on
    end)
  from public.experiment_sessions as session
  join public.experiment_metrics as metric using (user_id, experiment_id)
  join public.metric_definitions as definition
    on definition.user_id = metric.user_id and definition.id = metric.metric_id
  left join jsonb_to_recordset(p_measurement_dates) as planned(session_id uuid, metric_id uuid, expected_on date)
    on planned.session_id = session.id and planned.metric_id = metric.metric_id
  where session.user_id = experiment_owner and session.experiment_id = draft.id;

  if exists (
    select 1 from public.experiment_measurements as measurement
    join public.metric_definitions as definition
      on definition.user_id = measurement.user_id and definition.id = measurement.metric_id
    where measurement.user_id = experiment_owner and measurement.experiment_id = draft.id
      and definition.cadence = 'weekly' and extract(isodow from measurement.expected_on) <> 1
  ) or exists (
    select 1 from public.experiment_measurements as measurement
    join public.metric_definitions as definition
      on definition.user_id = measurement.user_id and definition.id = measurement.metric_id
    where measurement.user_id = experiment_owner and measurement.experiment_id = draft.id
      and definition.cadence in ('daily', 'weekly')
    group by measurement.metric_id, measurement.expected_on having count(*) > 1
  ) then
    raise exception 'A daily or weekly reading can fill only one slot per run, and weekly dates must be Mondays.'
      using errcode = '23514';
  end if;

  update public.experiments set status = 'active'
    where user_id = experiment_owner and id = draft.id;
  return draft.id;
end;
$$;

comment on function public.launch_experiment(uuid, jsonb) is
  'Validate a draft, materialize its session and metric slots, and activate atomically. Optional dates are an array of {session_id, metric_id, expected_on}; weekly dates use Monday anchors.';

revoke execute on function private.guard_experiment() from public, anon, authenticated;
revoke execute on function private.guard_experiment_protocol() from public, anon, authenticated;
revoke execute on function private.guard_experiment_measurement() from public, anon, authenticated;
revoke execute on function public.launch_experiment(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.launch_experiment(uuid, jsonb) to authenticated;
