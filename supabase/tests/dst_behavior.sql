-- PostgreSQL's explicit DST normalization behavior used by occurrence generation.
set timezone = 'UTC';

do $$
declare
  spring_instant timestamptz;
  fall_instant timestamptz;
  spring_local timestamp;
  fall_local timestamp;
begin
  spring_instant := timestamp '2026-03-08 02:30:00' at time zone 'America/New_York';
  spring_local := spring_instant at time zone 'America/New_York';
  if spring_local <> timestamp '2026-03-08 03:30:00' then
    raise exception 'Unexpected spring DST normalization: got %', spring_local;
  end if;

  fall_instant := timestamp '2026-11-01 01:30:00' at time zone 'America/New_York';
  fall_local := fall_instant at time zone 'America/New_York';
  if fall_local <> timestamp '2026-11-01 01:30:00' then
    raise exception 'Unexpected fall DST normalization: got %', fall_local;
  end if;
  if fall_instant <> (timestamp '2026-11-01 06:30:00' at time zone 'UTC') then
    raise exception 'Unexpected ambiguous fall-back instant: got %', fall_instant;
  end if;
end $$;
