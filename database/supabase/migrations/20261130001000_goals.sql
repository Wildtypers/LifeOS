create table public.goals (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  domain_id uuid not null,
  title text not null check (length(btrim(title)) > 0),
  description text,
  status text not null default 'planned'
    check (status in ('planned', 'in_progress', 'completed', 'paused', 'cancelled')),
  progress_method text not null default 'manual'
    check (progress_method in ('manual', 'milestone', 'metric')),
  priority smallint not null default 2 check (priority between 1 and 3),
  starts_on date check (isfinite(starts_on)),
  due_on date check (isfinite(due_on)),
  completed_at timestamptz check (isfinite(completed_at)),
  life_map_weight numeric(6,3) check (life_map_weight between 0 and 100),
  archived_at timestamptz check (isfinite(archived_at)),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  metric_target_goal_id uuid generated always as (
    case when progress_method = 'metric' then id end
  ) stored,
  primary key (user_id, id),
  unique (user_id, id, progress_method),
  foreign key (user_id, domain_id) references public.life_domains (user_id, id)
    on delete no action deferrable initially deferred,
  check (due_on >= starts_on),
  check ((status = 'completed') = (completed_at is not null))
);

create index goals_user_domain_idx on public.goals (user_id, domain_id);
create index goals_active_user_status_due_idx on public.goals (user_id, status, due_on)
  where archived_at is null;

create table public.goal_milestones (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  goal_id uuid not null,
  title text not null check (length(btrim(title)) > 0),
  position smallint not null check (position >= 0),
  due_on date check (isfinite(due_on)),
  completed_at timestamptz check (isfinite(completed_at)),
  weight numeric(6,3) not null default 1 check (weight > 0 and weight < 'Infinity'::numeric),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  unique (user_id, goal_id, position) deferrable initially deferred,
  foreign key (user_id, goal_id) references public.goals (user_id, id)
    on delete cascade deferrable initially deferred
);

create index goal_milestones_user_pending_due_idx
  on public.goal_milestones (user_id, due_on, goal_id)
  where completed_at is null and due_on is not null;

create table public.goal_progress_updates (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  goal_id uuid not null,
  recorded_on date not null check (isfinite(recorded_on)),
  percent numeric(5,2) not null check (percent between 0 and 100),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  required_progress_method text generated always as ('manual'::text) stored,
  primary key (user_id, goal_id, recorded_on),
  constraint goal_progress_updates_goal_method_fkey foreign key (user_id, goal_id, required_progress_method)
    references public.goals (user_id, id, progress_method)
    on delete cascade deferrable initially deferred
);

create table public.goal_metric_targets (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  goal_id uuid not null,
  metric_id uuid not null,
  baseline_value numeric not null,
  target_value numeric not null,
  baseline_on date not null check (isfinite(baseline_on)),
  window_days integer not null check (window_days > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  required_progress_method text generated always as ('metric'::text) stored,
  primary key (user_id, goal_id),
  constraint goal_metric_targets_goal_method_fkey foreign key (user_id, goal_id, required_progress_method)
    references public.goals (user_id, id, progress_method)
    on delete cascade deferrable initially deferred,
  foreign key (user_id, metric_id) references public.metric_definitions (user_id, id)
    on delete no action deferrable initially deferred,
  check (baseline_value > '-Infinity'::numeric and baseline_value < 'Infinity'::numeric),
  check (target_value > '-Infinity'::numeric and target_value < 'Infinity'::numeric),
  check (baseline_value <> target_value)
);

-- Defer both sides so a goal and its metric target can be created atomically.
alter table public.goals add constraint goals_metric_target_required_fkey
  foreign key (user_id, metric_target_goal_id) references public.goal_metric_targets (user_id, goal_id)
  on delete no action deferrable initially deferred;

create index goals_user_metric_target_idx on public.goals (user_id, metric_target_goal_id)
  where metric_target_goal_id is not null;
create index goal_metric_targets_user_metric_idx on public.goal_metric_targets (user_id, metric_id);

create function private.validate_goal_metric_target()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  metric public.metric_definitions%rowtype;
  bounds_kind text;
begin
  select definition.* into metric
    from public.metric_definitions as definition
    where definition.user_id = new.user_id and definition.id = new.metric_id
    for share;

  if not found then
    raise foreign_key_violation using message = 'Goal target metric must belong to the goal owner.';
  end if;

  if metric.archived_at is not null or metric.value_kind = 'boolean' then
    raise check_violation using message = 'Goal targets require an active, non-boolean metric.';
  end if;

  if metric.aggregation in ('last', 'average', 'min', 'max') then
    bounds_kind := case when metric.value_kind = 'count' and metric.aggregation = 'average'
      then 'numeric' else metric.value_kind end;
    if not private.valid_metric_number(bounds_kind, new.baseline_value, metric.min_value, metric.max_value)
      or not private.valid_metric_number(bounds_kind, new.target_value, metric.min_value, metric.max_value) then
      raise check_violation using message = 'Goal baseline and target values must be within the metric bounds.';
    end if;
  end if;

  if (metric.value_kind in ('duration', 'count')
      or metric.source_kind in ('activity_count', 'activity_duration')
      or metric.aggregation in ('count', 'days_count'))
    and least(new.baseline_value, new.target_value) < 0 then
    raise check_violation using message = 'Goal baseline and target values must be nonnegative for counts and durations.';
  end if;

  if (metric.aggregation in ('count', 'days_count')
      or (metric.aggregation <> 'average' and (metric.value_kind = 'count' or metric.source_kind = 'activity_count')))
    and (new.baseline_value <> trunc(new.baseline_value) or new.target_value <> trunc(new.target_value)) then
    raise check_violation using message = 'Goal baseline and target values must be whole numbers for this count aggregation.';
  end if;

  return new;
end;
$$;

revoke all on function private.validate_goal_metric_target() from public, anon, authenticated;

create trigger goal_metric_targets_validate_metric
  before insert or update of user_id, metric_id, baseline_value, target_value, baseline_on, window_days
  on public.goal_metric_targets for each row execute function private.validate_goal_metric_target();

create trigger goals_touch_version
  before update on public.goals for each row execute function private.touch_versioned_row();
create trigger goals_keep_owned_id
  before update of user_id, id on public.goals for each row execute function private.keep_owned_id();
create trigger goal_milestones_touch_updated_at
  before update on public.goal_milestones for each row execute function private.touch_updated_at();
create trigger goal_milestones_keep_owned_id
  before update of user_id, id on public.goal_milestones for each row execute function private.keep_owned_id();
create trigger goal_progress_updates_touch_updated_at
  before update on public.goal_progress_updates for each row execute function private.touch_updated_at();
create trigger goal_metric_targets_touch_updated_at
  before update on public.goal_metric_targets for each row execute function private.touch_updated_at();

select private.enable_owner_security('public.goals'::regclass);
select private.enable_owner_security('public.goal_milestones'::regclass);
select private.enable_owner_security('public.goal_progress_updates'::regclass);
select private.enable_owner_security('public.goal_metric_targets'::regclass);

create function public.create_metric_goal(
  p_title text,
  p_domain_id uuid,
  p_metric_id uuid,
  p_baseline_value numeric,
  p_target_value numeric,
  p_baseline_on date,
  p_window_days integer,
  p_goal_id uuid default null,
  p_due_on date default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  requested_id uuid := coalesce(p_goal_id, gen_random_uuid());
begin
  if owner_id is null or not private.has_active_profile() then
    raise insufficient_privilege using message = 'An active profile is required.';
  end if;

  insert into public.goals (user_id, id, title, domain_id, progress_method, due_on)
  values (owner_id, requested_id, p_title, p_domain_id, 'metric', p_due_on)
  on conflict (user_id, id) do nothing;

  if found then
    insert into public.goal_metric_targets (
      user_id, goal_id, metric_id, baseline_value, target_value, baseline_on, window_days
    )
    values (owner_id, requested_id, p_metric_id, p_baseline_value, p_target_value, p_baseline_on, p_window_days);
    return requested_id;
  end if;

  if exists (
    select 1
    from public.goals as goal
    join public.goal_metric_targets as target on target.user_id = goal.user_id and target.goal_id = goal.id
    where goal.user_id = owner_id and goal.id = requested_id
      and goal.title = p_title and goal.domain_id = p_domain_id and goal.due_on is not distinct from p_due_on
      and target.metric_id = p_metric_id and target.baseline_value = p_baseline_value
      and target.target_value = p_target_value and target.baseline_on = p_baseline_on
      and target.window_days = p_window_days
  ) then
    return requested_id;
  end if;

  raise unique_violation using message = 'A different goal already uses this ID.';
end;
$$;

revoke all on function public.create_metric_goal(text, uuid, uuid, numeric, numeric, date, integer, uuid, date)
  from public, anon, authenticated, service_role;
grant execute on function public.create_metric_goal(text, uuid, uuid, numeric, numeric, date, integer, uuid, date)
  to authenticated;
