-- Run as the database administrator against a local, migrated database.
begin;

create function pg_temp.assert_that(ok boolean, description text)
returns void language plpgsql as $$
begin
  if ok is distinct from true then
    raise exception 'Assertion failed: %', description;
  end if;
end;
$$;

create function pg_temp.expect_error(statement text, expected_state text)
returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'Expected SQLSTATE %', expected_state;
exception when others then
  if sqlstate <> expected_state then
    raise;
  end if;
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-000000000001', 'lifeos-schema-test-1@example.invalid'),
  ('00000000-0000-4000-a000-000000000002', 'lifeos-schema-test-2@example.invalid');

insert into public.life_domains (user_id, id, key, name, position)
values ('00000000-0000-4000-a000-000000000002', '00000000-0000-4000-b000-000000000002',
  'private_test_domain', 'Second owner domain', 8);

set local role anon;
select pg_temp.expect_error('select * from public.metric_readings', '42501');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-a000-000000000001';
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}';

do $$
declare
  owner_id uuid := auth.uid();
  domain_id uuid := (select id from public.life_domains where key = 'physical_health');
  mood_id uuid := (select id from public.metric_definitions where key = 'mood');
  energy_id uuid := (select id from public.metric_definitions where key = 'energy');
  exercise_id uuid := (select id from public.metric_definitions where key = 'exercise');
  checkin public.daily_checkins%rowtype;
  saved_reading_id uuid;
  note_id uuid;
  activity_id uuid;
  saved_goal_id uuid;
  saved_vision_id uuid;
  saved_objective_id uuid;
  saved_experiment_id uuid;
  baseline_id uuid;
  intervention_id uuid;
  baseline_session_id uuid;
  suggestion_id uuid;
begin
  perform pg_temp.assert_that((select count(*) from public.profiles) = 1, 'profile isolation');
  perform pg_temp.assert_that((select count(*) from public.life_domains) = 8, 'eight seeded domains');
  perform pg_temp.assert_that(mood_id is not null and energy_id is not null, 'seeded check-in metrics');
  perform pg_temp.expect_error('update public.profiles set deletion_requested_at = now()', '42501');
  perform pg_temp.expect_error($sql$update public.user_settings
    set dashboard_layout = '["goals","goals"]'$sql$, '23514');
  perform pg_temp.expect_error($sql$insert into public.journal_entries (user_id, local_date, time_zone, body)
    values ('00000000-0000-4000-a000-000000000002', '2026-11-30', 'UTC', 'Wrong owner')$sql$, '42501');
  perform pg_temp.expect_error(format($sql$insert into public.goals (user_id, domain_id, title)
    values (%L, '00000000-0000-4000-b000-000000000002', 'Foreign domain');
    set constraints all immediate$sql$, owner_id), '23503');

  checkin := public.save_daily_checkin('2026-11-30', 'UTC', jsonb_build_object(mood_id, 7));
  perform pg_temp.assert_that(checkin.version = 1, 'first submission creates one check-in');
  checkin := public.save_daily_checkin('2026-11-30', 'UTC', jsonb_build_object(energy_id, 8), 1);
  perform pg_temp.assert_that(checkin.version = 2, 'second submission advances the version');
  perform pg_temp.assert_that((select count(*) from public.metric_series) = 2, 'partial save preserves previous answers');
  perform pg_temp.expect_error(format('select public.save_daily_checkin(%L, %L, %L, 1)',
    '2026-11-30', 'UTC', jsonb_build_object(mood_id, 6)), '40001');
  perform pg_temp.expect_error(format('select public.save_daily_checkin(%L, %L, %L, 2)',
    '2026-11-30', 'UTC', jsonb_build_object(mood_id, 11)), '23514');
  perform pg_temp.assert_that((select version from public.daily_checkins) = 2, 'invalid patch rolls back its version change');
  checkin := public.save_daily_checkin('2026-11-30', 'UTC', jsonb_build_object(energy_id, null), 2);
  perform pg_temp.assert_that((select count(*) from public.metric_series) = 1, 'explicit null clears only the selected answer');
  select id into saved_reading_id from public.metric_readings where metric_id = mood_id;

  insert into public.journal_entries (user_id, local_date, time_zone, body)
  values (owner_id, '2026-11-30', 'UTC', 'Two workouts.') returning id into note_id;
  insert into public.activity_logs (user_id, journal_entry_id, activity_type, title, local_date, time_zone, duration_minutes)
  values (owner_id, note_id, 'workout', 'Morning workout', '2026-11-30', 'UTC', 20)
  returning id into activity_id;
  insert into public.activity_logs (user_id, activity_type, title, local_date, time_zone, duration_minutes)
  values (owner_id, 'workout', 'Evening workout', '2026-11-30', 'UTC', 30);
  perform pg_temp.assert_that((select number_value from public.metric_series where metric_id = exercise_id) = 2,
    'activity series has one total per day');
  delete from public.journal_entries where id = note_id;
  perform pg_temp.assert_that(exists (select 1 from public.activity_logs where id = activity_id and journal_entry_id is null),
    'confirmed activity survives source note deletion');

  perform pg_temp.expect_error(format($sql$insert into public.goals (user_id, domain_id, title, progress_method)
    values (%L, %L, 'Incomplete metric goal', 'metric'); set constraints all immediate$sql$, owner_id, domain_id), '23503');
  saved_goal_id := public.create_metric_goal('Improve mood', domain_id, mood_id, 5, 8, '2026-11-30', 7);
  perform pg_temp.assert_that(exists (select 1 from public.goal_metric_targets where goal_id = saved_goal_id),
    'atomic metric goal and target');
  perform pg_temp.assert_that(
    public.create_metric_goal('Improve mood', domain_id, mood_id, 5, 8, '2026-11-30', 7, saved_goal_id) = saved_goal_id,
    'retried goal creation returns the same goal'
  );
  perform pg_temp.expect_error(format($sql$insert into public.goal_progress_updates (user_id, goal_id, recorded_on, percent)
    values (%L, %L, '2026-11-30', 50); set constraints all immediate$sql$, owner_id, saved_goal_id), '23503');

  insert into public.visions (user_id, title, starts_on, ends_on)
  values (owner_id, 'Year plan', '2026-01-01', '2026-12-31') returning id into saved_vision_id;
  perform pg_temp.expect_error(format($sql$insert into public.objectives (
    user_id, vision_id, title, starts_on, ends_on, position
  ) values (%L, %L, 'Outside vision', '2027-01-01', '2027-01-03', 0)$sql$, owner_id, saved_vision_id), '23514');
  insert into public.objectives (user_id, vision_id, title, starts_on, ends_on, position)
  values (owner_id, saved_vision_id, 'Quarterly objective', '2026-10-01', '2026-12-31', 0) returning id into saved_objective_id;
  insert into public.objective_goals (user_id, objective_id, goal_id) values (owner_id, saved_objective_id, saved_goal_id);

  insert into public.saved_recommendations (
    user_id, suggestion_key, kind, title, body, metric_a_id, metric_b_id,
    window_start, window_end, lag_days, matched_n, estimate, method_version
  )
  values (owner_id, 'test-mood-energy', 'correlation', 'Test mood and energy', 'A saved test snapshot',
    mood_id, energy_id, '2026-11-30', '2026-12-07', 0, 4, 0.5, 'pearson-v1')
  returning id into suggestion_id;
  update public.metric_readings set number_value = 8 where id = saved_reading_id;
  perform pg_temp.assert_that((select stale_at is not null from public.saved_recommendations where id = suggestion_id),
    'editing source evidence marks the recommendation stale');

  insert into public.experiments (
    user_id, title, question, hypothesis, design, starts_on, ends_on, time_zone, recommendation_id
  )
  values (owner_id, 'Test run', 'Does the intervention affect mood?', 'Mood will rise', 'baseline_intervention',
    '2026-11-30', '2026-12-05', 'UTC', suggestion_id)
  returning id into saved_experiment_id;
  perform pg_temp.expect_error(format('update public.experiments set status = %L where id = %L', 'active', saved_experiment_id), '23514');
  insert into public.experiment_conditions (user_id, experiment_id, name, position)
  values (owner_id, saved_experiment_id, 'Baseline', 0) returning id into baseline_id;
  insert into public.experiment_conditions (user_id, experiment_id, name, position)
  values (owner_id, saved_experiment_id, 'Intervention', 1) returning id into intervention_id;
  insert into public.experiment_metrics (user_id, experiment_id, metric_id, role, aggregation)
  values (owner_id, saved_experiment_id, mood_id, 'primary', 'average');
  insert into public.experiment_sessions (user_id, experiment_id, condition_id, scheduled_on)
  values (owner_id, saved_experiment_id, baseline_id, '2026-11-30') returning id into baseline_session_id;
  insert into public.experiment_sessions (user_id, experiment_id, condition_id, scheduled_on)
  values (owner_id, saved_experiment_id, intervention_id, '2026-12-01');
  perform public.launch_experiment(saved_experiment_id);
  perform pg_temp.assert_that((select count(*) from public.experiment_measurements) = 2, 'launch creates planned slots');
  update public.experiment_measurements m set reading_id = saved_reading_id where m.session_id = baseline_session_id;
  set constraints all immediate;
  perform pg_temp.assert_that((select m.reading_id is not null from public.experiment_measurements m
    where m.session_id = baseline_session_id), 'a slot links to the existing reading');

  delete from public.metric_readings where id = saved_reading_id;
  perform pg_temp.assert_that((select m.reading_id is null from public.experiment_measurements m
    where m.session_id = baseline_session_id), 'deleting a reading leaves its planned slot');
  perform pg_temp.assert_that(not exists (select 1 from public.saved_recommendations where id = suggestion_id),
    'deleting source evidence purges the saved copy');
  perform pg_temp.assert_that((select recommendation_id is null from public.experiments where id = saved_experiment_id),
    'purging a recommendation preserves the experiment');
end;
$$;

set local request.jwt.claim.sub = '00000000-0000-4000-a000-000000000002';
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-000000000002","role":"authenticated"}';
select pg_temp.assert_that((select count(*) from public.metric_series) = 0, 'series hides both recorded and derived values');
set local request.jwt.claim.sub = '00000000-0000-4000-a000-000000000001';
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}';
reset role;
update public.profiles set deletion_requested_at = now() where user_id = '00000000-0000-4000-a000-000000000001';
set local role authenticated;
select pg_temp.assert_that((select count(*) from public.activity_logs) = 0, 'deletion blocks existing JWT reads');
select pg_temp.expect_error($sql$select public.save_daily_checkin('2026-11-30', 'UTC', '{}')$sql$, '42501');

reset role;
set constraints all deferred;
delete from auth.users where id = '00000000-0000-4000-a000-000000000001';
set constraints all immediate;
select pg_temp.assert_that((
  select count(*) from public.profiles
  where user_id = '00000000-0000-4000-a000-000000000001'
) = 0, 'auth deletion purges the profile');
select pg_temp.assert_that((
  select count(*) from public.experiment_measurements
  where user_id = '00000000-0000-4000-a000-000000000001'
) = 0, 'auth deletion cascades through the experiment');
select pg_temp.assert_that((
  select count(*) from public.life_domains
  where user_id = '00000000-0000-4000-a000-000000000002'
) = 9, 'other accounts survive deletion');

rollback;
\echo LifeOS database checks passed
