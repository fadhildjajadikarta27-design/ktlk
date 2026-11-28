create schema kotaloka;

create table kotaloka.profiles (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint not null unique check (telegram_id > 0),
  alias text not null default 'Warga Melati',
  created_at timestamptz not null default clock_timestamp()
);

create table kotaloka.player_state (
  player_id uuid primary key references kotaloka.profiles(id) on delete cascade,
  version bigint not null default 0 check (version >= 0),
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  last_tick_ms bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint,
  last_step_ms bigint not null default 0
);

create table kotaloka.wallets (
  player_id uuid primary key references kotaloka.profiles(id) on delete cascade,
  balance bigint not null check (balance >= 0)
);

create table kotaloka.kc_ledger (
  entry_no bigint generated always as identity primary key,
  player_id uuid not null references kotaloka.profiles(id) on delete cascade,
  entry_id text not null,
  delta bigint not null check (delta <> 0),
  reason text not null check (reason in ('grant', 'wage', 'food', 'rent')),
  balance_after bigint not null check (balance_after >= 0),
  recorded_ms bigint not null,
  unique (player_id, entry_id)
);

create index kc_ledger_player_order on kotaloka.kc_ledger (player_id, entry_no);

create table kotaloka.telegram_exchanges (
  hash text primary key,
  expires_at timestamptz not null
);

create index telegram_exchanges_expiry on kotaloka.telegram_exchanges (expires_at);

create table kotaloka.player_sessions (
  hash text primary key,
  player_id uuid not null references kotaloka.profiles(id) on delete cascade,
  launch_hash text not null,
  expires_at timestamptz not null
);

create index player_sessions_expiry on kotaloka.player_sessions (expires_at);
create index player_sessions_player on kotaloka.player_sessions (player_id);

create table kotaloka.game_requests (
  player_id uuid not null references kotaloka.profiles(id) on delete cascade,
  request_id uuid not null,
  command jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (player_id, request_id)
);

create index game_requests_player_created on kotaloka.game_requests (player_id, created_at);

create table kotaloka.auth_attempts (
  bucket timestamptz primary key,
  count integer not null check (count > 0)
);

alter table kotaloka.profiles enable row level security;
alter table kotaloka.player_state enable row level security;
alter table kotaloka.wallets enable row level security;
alter table kotaloka.kc_ledger enable row level security;
alter table kotaloka.telegram_exchanges enable row level security;
alter table kotaloka.player_sessions enable row level security;
alter table kotaloka.game_requests enable row level security;
alter table kotaloka.auth_attempts enable row level security;

revoke all on schema kotaloka from public, anon, authenticated;
grant usage on schema kotaloka to service_role;
grant select, insert, update, delete on all tables in schema kotaloka to service_role;
grant usage on all sequences in schema kotaloka to service_role;

create function kotaloka.snapshot(p_player uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select s.body || jsonb_build_object(
    'version', s.version,
    'balance', w.balance,
    'ledger', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.entry_id, 'delta', l.delta, 'reason', l.reason,
        'after', l.balance_after, 'at', l.recorded_ms
      ) order by l.entry_no)
      from kotaloka.kc_ledger l where l.player_id = p_player
    ), '[]'::jsonb)
  )
  from kotaloka.player_state s join kotaloka.wallets w using (player_id)
  where s.player_id = p_player
$$;

create function kotaloka.prior_request(p_player uuid, p_request uuid, p_command jsonb) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when r.command = p_command then
    jsonb_build_object('status', 'replay', 'result', r.result, 'state', kotaloka.snapshot(p_player))
  else jsonb_build_object('status', 'reused') end
  from kotaloka.game_requests r where r.player_id = p_player and r.request_id = p_request
$$;

create function public.kotaloka_auth_attempt() returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  minute_bucket timestamptz := date_trunc('minute', clock_timestamp());
  attempts integer;
begin
  delete from kotaloka.auth_attempts where bucket < minute_bucket - interval '1 minute';
  insert into kotaloka.auth_attempts (bucket, count) values (minute_bucket, 1)
  on conflict (bucket) do update set count = kotaloka.auth_attempts.count + 1
  where kotaloka.auth_attempts.count < 90
  returning count into attempts;
  return attempts is not null;
end
$$;

create function public.kotaloka_exchange(
  p_telegram_id bigint, p_replay text, p_hash text, p_launch text, p_previous text,
  p_initial jsonb, p_session_seconds integer, p_replay_seconds integer
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  player uuid;
  now_at timestamptz := clock_timestamp();
begin
  delete from kotaloka.telegram_exchanges where expires_at <= now_at;
  insert into kotaloka.telegram_exchanges (hash, expires_at)
  values (p_replay, now_at + make_interval(secs => p_replay_seconds))
  on conflict do nothing;
  if not found then return jsonb_build_object('status', 'reused'); end if;

  insert into kotaloka.profiles (telegram_id) values (p_telegram_id)
  on conflict (telegram_id) do update set telegram_id = excluded.telegram_id
  returning id into player;

  insert into kotaloka.player_state (player_id, body)
  values (player, p_initial - array['version', 'balance', 'ledger'])
  on conflict do nothing;
  if found then
    insert into kotaloka.wallets (player_id, balance) values (player, (p_initial->>'balance')::bigint);
    insert into kotaloka.kc_ledger (player_id, entry_id, delta, reason, balance_after, recorded_ms)
    values (player, 'initial-kc-grant', (p_initial->>'balance')::bigint, 'grant', (p_initial->>'balance')::bigint, 0);
  end if;

  delete from kotaloka.player_sessions where hash = p_previous or expires_at <= now_at;
  insert into kotaloka.player_sessions (hash, player_id, launch_hash, expires_at)
  values (p_hash, player, p_launch, now_at + make_interval(secs => p_session_seconds));
  delete from kotaloka.game_requests where player_id = player and created_at < now_at - interval '1 day';
  return jsonb_build_object('status', 'ok', 'state', kotaloka.snapshot(player));
end
$$;

create function public.kotaloka_read(
  p_hash text, p_launch text, p_request uuid default null, p_command jsonb default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  player uuid;
  prior jsonb;
begin
  select s.player_id into player from kotaloka.player_sessions s
  where s.hash = p_hash and s.expires_at > clock_timestamp() and s.launch_hash = p_launch;
  if not found then return jsonb_build_object('status', 'unauthorized'); end if;

  if p_request is not null then
    prior := kotaloka.prior_request(player, p_request, p_command);
    if prior is not null then return prior; end if;
  end if;
  return (
    select jsonb_build_object(
      'status', 'ok', 'state', kotaloka.snapshot(player), 'lastTick', s.last_tick_ms, 'lastStep', s.last_step_ms,
      'at', (extract(epoch from clock_timestamp()) * 1000)::bigint
    )
    from kotaloka.player_state s where s.player_id = player
  );
end
$$;

create function public.kotaloka_commit(
  p_hash text, p_launch text, p_expected bigint, p_request uuid, p_command jsonb, p_body jsonb,
  p_version bigint, p_balance bigint, p_entries jsonb, p_feedback text, p_at bigint
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  player uuid;
  current_version bigint;
  current_balance bigint;
  entry jsonb;
  change bigint;
  prior jsonb;
  response jsonb;
  action_type text := p_command #>> '{action,type}';
begin
  select s.player_id into player from kotaloka.player_sessions s
  where s.hash = p_hash and s.expires_at > clock_timestamp() and s.launch_hash = p_launch for share;
  if not found then return jsonb_build_object('status', 'unauthorized'); end if;

  select s.version into current_version from kotaloka.player_state s where s.player_id = player for update;
  if p_request is not null then
    prior := kotaloka.prior_request(player, p_request, p_command);
    if prior is not null then return prior; end if;
  end if;
  if current_version <> p_expected then
    return jsonb_build_object('status', 'conflict', 'state', kotaloka.snapshot(player));
  end if;
  if p_version <> current_version + 1 then raise exception 'invalid save version'; end if;

  select w.balance into current_balance from kotaloka.wallets w where w.player_id = player;
  for entry in select value from jsonb_array_elements(p_entries) loop
    change := (entry->>'delta')::bigint;
    current_balance := current_balance + change;
    if current_balance <> (entry->>'after')::bigint or current_balance < 0 then raise exception 'invalid KC ledger'; end if;
    insert into kotaloka.kc_ledger (player_id, entry_id, delta, reason, balance_after, recorded_ms)
    values (player, entry->>'id', change, entry->>'reason', current_balance, (entry->>'at')::bigint);
  end loop;
  if current_balance <> p_balance then raise exception 'invalid KC balance'; end if;
  if jsonb_array_length(p_entries) > 0 then
    update kotaloka.wallets set balance = current_balance where player_id = player;
  end if;

  update kotaloka.player_state set version = p_version, body = p_body,
    last_tick_ms = case when action_type = 'tick' then p_at else last_tick_ms end,
    last_step_ms = case when action_type = 'step' then p_at else last_step_ms end
  where player_id = player;

  response := jsonb_build_object('state', kotaloka.snapshot(player));
  if p_feedback is not null then response := response || jsonb_build_object('feedback', p_feedback); end if;
  if p_request is not null then
    insert into kotaloka.game_requests (player_id, request_id, command, result)
    values (player, p_request, p_command, response);
  end if;
  return jsonb_build_object('status', 'ok', 'result', response);
end
$$;

revoke execute on all functions in schema kotaloka from public, anon, authenticated;
grant execute on all functions in schema kotaloka to service_role;

revoke execute on function public.kotaloka_auth_attempt() from public, anon, authenticated;
revoke execute on function public.kotaloka_exchange(bigint, text, text, text, text, jsonb, integer, integer) from public, anon, authenticated;
revoke execute on function public.kotaloka_read(text, text, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.kotaloka_commit(text, text, bigint, uuid, jsonb, jsonb, bigint, bigint, jsonb, text, bigint) from public, anon, authenticated;
grant execute on function public.kotaloka_auth_attempt() to service_role;
grant execute on function public.kotaloka_exchange(bigint, text, text, text, text, jsonb, integer, integer) to service_role;
grant execute on function public.kotaloka_read(text, text, uuid, jsonb) to service_role;
grant execute on function public.kotaloka_commit(text, text, bigint, uuid, jsonb, jsonb, bigint, bigint, jsonb, text, bigint) to service_role;
