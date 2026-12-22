-- PostgreSQL timezone conversion contract for the configured schedule generator.
-- Run after migrations against PostgreSQL 15+.

do $test$
declare
  spring_instant timestamptz;
  spring_roundtrip timestamp;
  fall_instant timestamptz;
begin
  spring_instant := timestamp '2026-03-29 02:30' at time zone 'Europe/Berlin';
  spring_roundtrip := spring_instant at time zone 'Europe/Berlin';
  if spring_instant <> timestamptz '2026-03-29 01:30:00+00' then
    raise exception 'Unexpected spring DST gap resolution: %', spring_instant;
  end if;
  if spring_roundtrip <> timestamp '2026-03-29 03:30:00' then
    raise exception 'Spring DST gap did not normalize to 03:30: %', spring_roundtrip;
  end if;

  fall_instant := timestamp '2026-10-25 02:30' at time zone 'Europe/Berlin';
  if fall_instant <> timestamptz '2026-10-25 01:30:00+00' then
    raise exception 'Unexpected fall DST overlap resolution: %', fall_instant;
  end if;
end
$test$;
