create table public.saved_recommendations (
    user_id uuid not null references public.profiles (user_id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    suggestion_key text not null check (btrim(suggestion_key) <> ''),
    kind text not null check (kind in ('correlation', 'trend', 'goal')),
    title text not null check (btrim(title) <> ''),
    body text not null check (btrim(body) <> ''),
    goal_id uuid,
    metric_a_id uuid,
    metric_b_id uuid,
    window_start date,
    window_end date,
    lag_days integer,
    matched_n integer check (matched_n >= 0),
    estimate numeric check (estimate not in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)),
    method_version text not null check (btrim(method_version) <> ''),
    stale_at timestamptz check (isfinite(stale_at)),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (user_id, id),
    unique (user_id, suggestion_key),
    foreign key (user_id, goal_id) references public.goals (user_id, id)
        on delete set null (goal_id),
    foreign key (user_id, metric_a_id) references public.metric_definitions (user_id, id)
        on delete no action deferrable initially deferred,
    foreign key (user_id, metric_b_id) references public.metric_definitions (user_id, id)
        on delete no action deferrable initially deferred,
    constraint saved_recommendations_window check (
        (window_start is null and window_end is null)
        or (
            window_start is not null and window_end is not null
            and isfinite(window_start) and isfinite(window_end) and window_start < window_end
        )
    ),
    constraint saved_recommendations_correlation_evidence check (
        kind <> 'correlation'
        or (
            metric_a_id is not null and metric_b_id is not null and metric_a_id <> metric_b_id
            and window_start is not null and window_end is not null
            and lag_days is not null and matched_n is not null
            and estimate is not null and estimate between -1 and 1
        )
    )
);

comment on column public.saved_recommendations.window_end is 'Exclusive end of the evidence date window.';
comment on column public.saved_recommendations.stale_at is 'First time an observed source edit invalidated this saved snapshot.';

create index saved_recommendations_created_idx
    on public.saved_recommendations (user_id, created_at desc, id desc);
create index saved_recommendations_goal_idx
    on public.saved_recommendations (user_id, goal_id) where goal_id is not null;
create index saved_recommendations_metric_a_idx
    on public.saved_recommendations (user_id, metric_a_id) where metric_a_id is not null;
create index saved_recommendations_metric_b_idx
    on public.saved_recommendations (user_id, metric_b_id) where metric_b_id is not null;

create trigger saved_recommendations_touch_updated_at before update on public.saved_recommendations
    for each row execute function private.touch_updated_at();

create table public.visions (
    user_id uuid not null references public.profiles (user_id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    title text not null check (btrim(title) <> ''),
    description text,
    starts_on date not null,
    ends_on date not null,
    archived_at timestamptz check (isfinite(archived_at)),
    version bigint not null default 1 check (version > 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (user_id, id),
    constraint visions_period check (
        isfinite(starts_on) and isfinite(ends_on) and starts_on <= ends_on
    )
);

create index visions_active_period_idx on public.visions (user_id, starts_on, ends_on)
    where archived_at is null;

create trigger visions_touch_version before update on public.visions
    for each row execute function private.touch_versioned_row();
create trigger visions_keep_identity before update of user_id, id on public.visions
    for each row execute function private.keep_owned_id();

create table public.objectives (
    user_id uuid not null references public.profiles (user_id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    vision_id uuid not null,
    title text not null check (btrim(title) <> ''),
    description text,
    starts_on date not null,
    ends_on date not null,
    position integer not null default 0 check (position >= 0),
    archived_at timestamptz check (isfinite(archived_at)),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (user_id, id),
    foreign key (user_id, vision_id) references public.visions (user_id, id) on delete cascade,
    constraint objectives_period check (
        isfinite(starts_on) and isfinite(ends_on) and starts_on <= ends_on
    )
);

create index objectives_vision_position_idx on public.objectives (user_id, vision_id, position, id);

create trigger objectives_touch_updated_at before update on public.objectives
    for each row execute function private.touch_updated_at();
create trigger objectives_keep_identity before update of user_id, id on public.objectives
    for each row execute function private.keep_owned_id();

create function private.check_objective_vision_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    vision_start date;
    vision_end date;
begin
    -- A BEFORE trigger executes before the RLS WITH CHECK policy.
    if auth.uid() is not null and auth.uid() <> new.user_id then
        raise insufficient_privilege using message = 'An objective must be owned by its creator.';
    end if;

    if tg_op = 'UPDATE' then
        if (new.user_id, new.vision_id, new.starts_on, new.ends_on)
            is not distinct from (old.user_id, old.vision_id, old.starts_on, old.ends_on) then
            return new;
        end if;
    end if;

    -- A write conflicts with concurrent changes to the vision even in a repeatable snapshot.
    -- The standard vision touch trigger advances its version for the roadmap change.
    update public.visions as vision
    set ends_on = vision.ends_on
    where vision.user_id = new.user_id and vision.id = new.vision_id
    returning vision.starts_on, vision.ends_on into vision_start, vision_end;

    if not found then
        raise foreign_key_violation using
            message = 'An objective must reference an existing vision owned by the same user.',
            constraint = 'objectives_user_id_vision_id_fkey';
    end if;
    if new.starts_on < vision_start or new.ends_on > vision_end then
        raise check_violation using
            message = 'The objective period must be within the vision period.',
            constraint = 'objectives_within_vision_period';
    end if;
    return new;
end;
$$;

create function private.check_vision_objective_periods()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if exists (
        select 1
        from public.objectives as objective
        where objective.user_id = old.user_id and objective.vision_id = old.id
            and (objective.starts_on < new.starts_on or objective.ends_on > new.ends_on)
    ) then
        raise check_violation using
            message = 'The vision period must contain all of its objective periods.',
            constraint = 'objectives_within_vision_period';
    end if;
    return new;
end;
$$;

revoke execute on function private.check_objective_vision_period() from public, anon, authenticated;
revoke execute on function private.check_vision_objective_periods() from public, anon, authenticated;

create trigger objectives_check_vision_period
    before insert or update of user_id, vision_id, starts_on, ends_on on public.objectives
    for each row execute function private.check_objective_vision_period();

create trigger visions_check_objective_periods before update of starts_on, ends_on on public.visions
    for each row
    when ((old.starts_on, old.ends_on) is distinct from (new.starts_on, new.ends_on))
    execute function private.check_vision_objective_periods();

create table public.objective_goals (
    user_id uuid not null references public.profiles (user_id) on delete cascade,
    objective_id uuid not null,
    goal_id uuid not null,
    created_at timestamptz not null default now(),
    primary key (user_id, objective_id, goal_id),
    foreign key (user_id, objective_id) references public.objectives (user_id, id) on delete cascade,
    foreign key (user_id, goal_id) references public.goals (user_id, id)
        on delete no action deferrable initially deferred
);

create index objective_goals_goal_idx on public.objective_goals (user_id, goal_id, objective_id);

create table public.planned_actions (
    user_id uuid not null references public.profiles (user_id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    title text not null check (btrim(title) <> ''),
    scheduled_on date not null check (isfinite(scheduled_on)),
    scheduled_at timestamptz check (isfinite(scheduled_at)),
    time_zone text not null,
    planned_minutes integer check (planned_minutes > 0),
    goal_id uuid,
    milestone_id uuid,
    completed_at timestamptz check (isfinite(completed_at)),
    cancelled_at timestamptz check (isfinite(cancelled_at)),
    version bigint not null default 1 check (version > 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (user_id, id),
    foreign key (user_id, goal_id) references public.goals (user_id, id)
        on delete set null (goal_id),
    foreign key (user_id, milestone_id) references public.goal_milestones (user_id, id)
        on delete set null (milestone_id),
    constraint planned_actions_at_most_one_target check (num_nonnulls(goal_id, milestone_id) <= 1),
    constraint planned_actions_single_terminal_state check (num_nonnulls(completed_at, cancelled_at) <= 1),
    constraint planned_actions_schedule_local_day check (
        case
            when not private.valid_time_zone(time_zone) then false
            when scheduled_at is null then true
            else (scheduled_at at time zone time_zone)::date = scheduled_on
        end
    )
);

create index planned_actions_schedule_idx on public.planned_actions (user_id, scheduled_on, scheduled_at, id);
create index planned_actions_goal_idx on public.planned_actions (user_id, goal_id) where goal_id is not null;
create index planned_actions_milestone_idx on public.planned_actions (user_id, milestone_id)
    where milestone_id is not null;

create trigger planned_actions_touch_version before update on public.planned_actions
    for each row execute function private.touch_versioned_row();
create trigger planned_actions_keep_identity before update of user_id, id on public.planned_actions
    for each row execute function private.keep_owned_id();

create table public.reviews (
    user_id uuid not null references public.profiles (user_id) on delete cascade,
    id uuid not null default gen_random_uuid(),
    kind text not null check (kind in ('weekly', 'monthly')),
    period_start date not null,
    period_end date not null,
    scheduled_at timestamptz check (isfinite(scheduled_at)),
    completed_at timestamptz check (isfinite(completed_at)),
    notes text,
    version bigint not null default 1 check (version > 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (user_id, id),
    unique (user_id, kind, period_start),
    constraint reviews_cadence_period check (
        isfinite(period_start) and isfinite(period_end) and period_start < period_end
        and case kind
            when 'weekly' then extract(isodow from period_start) = 1 and period_end = period_start + 7
            when 'monthly' then extract(day from period_start) = 1
                and period_end = (period_start + interval '1 month')::date
            else false
        end
    )
);

comment on column public.reviews.period_end is 'Exclusive end of the review period.';

create index reviews_pending_schedule_idx on public.reviews (user_id, scheduled_at, id)
    where completed_at is null and scheduled_at is not null;

create trigger reviews_touch_version before update on public.reviews
    for each row execute function private.touch_versioned_row();
create trigger reviews_keep_identity before update of user_id, id on public.reviews
    for each row execute function private.keep_owned_id();

create function private.invalidate_saved_recommendations(
    owner_id uuid, metric_ids uuid[], fact_date date, purge boolean default false
)
returns void
language sql
set search_path = ''
as $$
    -- Deletion purges evidence snapshots. Other changes retain the snapshot and mark it stale.
    with affected as (
        select recommendation.id
        from public.saved_recommendations as recommendation
        where recommendation.user_id = owner_id
            and (purge or recommendation.stale_at is null)
            and (recommendation.metric_a_id = any(metric_ids) or recommendation.metric_b_id = any(metric_ids))
            and (
                recommendation.window_start is null
                or (
                    -- Either end may be affected by a lagged pairing. Expand the half-open window
                    -- conservatively and compare day counts to avoid date and integer overflow.
                    extract(julian from fact_date) - extract(julian from recommendation.window_start)
                        >= -abs(coalesce(recommendation.lag_days, 0)::bigint)
                    and extract(julian from fact_date) - extract(julian from recommendation.window_end)
                        < abs(coalesce(recommendation.lag_days, 0)::bigint)
                )
            )
            and exists (
                select 1 from public.profiles as profile
                where profile.user_id = owner_id and profile.deletion_requested_at is null
            )
    ), removed as (
        delete from public.saved_recommendations as recommendation
        using affected
        where purge and recommendation.user_id = owner_id and recommendation.id = affected.id
    )
    update public.saved_recommendations as recommendation
    set stale_at = statement_timestamp()
    from affected
    where not purge and recommendation.user_id = owner_id and recommendation.id = affected.id
        and recommendation.stale_at is null;
$$;

create function private.invalidate_recommendations_from_metric_reading()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if tg_op = 'INSERT' then
        perform private.invalidate_saved_recommendations(new.user_id, array[new.metric_id], new.local_date);
    elsif tg_op = 'DELETE' then
        perform private.invalidate_saved_recommendations(
            old.user_id, array[old.metric_id], old.local_date, purge => true
        );
    elsif (new.user_id, new.metric_id, new.local_date)
        is distinct from (old.user_id, old.metric_id, old.local_date) then
        perform private.invalidate_saved_recommendations(old.user_id, array[old.metric_id], old.local_date);
        perform private.invalidate_saved_recommendations(new.user_id, array[new.metric_id], new.local_date);
    elsif (new.cadence, new.number_value, new.boolean_value)
        is distinct from (old.cadence, old.number_value, old.boolean_value) then
        perform private.invalidate_saved_recommendations(new.user_id, array[new.metric_id], new.local_date);
    end if;
    return null;
end;
$$;

create function private.invalidate_recommendations_for_activity_metrics(
    owner_id uuid, fact_type text, fact_date date, include_count boolean, include_duration boolean,
    purge boolean default false
)
returns void
language sql
set search_path = ''
as $$
    select private.invalidate_saved_recommendations(owner_id, array_agg(metric.id), fact_date, purge)
    from public.metric_definitions as metric
    where metric.user_id = owner_id and metric.activity_type = fact_type
        and (
            (include_count and metric.source_kind = 'activity_count')
            or (include_duration and metric.source_kind = 'activity_duration')
        )
    having count(*) > 0;
$$;

create function private.invalidate_recommendations_from_activity_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if tg_op = 'INSERT' then
        perform private.invalidate_recommendations_for_activity_metrics(
            new.user_id, new.activity_type, new.local_date, true, new.duration_minutes is not null
        );
    elsif tg_op = 'DELETE' then
        perform private.invalidate_recommendations_for_activity_metrics(
            old.user_id, old.activity_type, old.local_date, true, old.duration_minutes is not null, purge => true
        );
    elsif (new.user_id, new.activity_type, new.local_date)
        is distinct from (old.user_id, old.activity_type, old.local_date) then
        perform private.invalidate_recommendations_for_activity_metrics(
            old.user_id, old.activity_type, old.local_date, true, old.duration_minutes is not null
        );
        perform private.invalidate_recommendations_for_activity_metrics(
            new.user_id, new.activity_type, new.local_date, true, new.duration_minutes is not null
        );
    elsif new.duration_minutes is distinct from old.duration_minutes then
        perform private.invalidate_recommendations_for_activity_metrics(
            new.user_id, new.activity_type, new.local_date, false, true
        );
    end if;
    return null;
end;
$$;

revoke execute on function private.invalidate_saved_recommendations(uuid, uuid[], date, boolean)
    from public, anon, authenticated;
revoke execute on function private.invalidate_recommendations_from_metric_reading()
    from public, anon, authenticated;
revoke execute on function private.invalidate_recommendations_for_activity_metrics(
    uuid, text, date, boolean, boolean, boolean
)
    from public, anon, authenticated;
revoke execute on function private.invalidate_recommendations_from_activity_log()
    from public, anon, authenticated;

create trigger metric_readings_invalidate_saved_recommendations
    after insert or update of user_id, metric_id, local_date, cadence, number_value, boolean_value or delete
    on public.metric_readings
    for each row execute function private.invalidate_recommendations_from_metric_reading();

create trigger activity_logs_invalidate_saved_recommendations
    after insert or update of user_id, activity_type, local_date, duration_minutes or delete on public.activity_logs
    for each row execute function private.invalidate_recommendations_from_activity_log();

select private.enable_owner_security('public.saved_recommendations', allow_update => false, allow_delete => true);
select private.enable_owner_security('public.visions');
select private.enable_owner_security('public.objectives');
select private.enable_owner_security('public.objective_goals', allow_update => false, allow_delete => true);
select private.enable_owner_security('public.planned_actions');
select private.enable_owner_security('public.reviews');
