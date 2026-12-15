-- 0009: first-party visit analytics (admin → Analítica).
-- The website's server (service role) writes anonymous events; nobody else can
-- read or write them (RLS on, no policies, anon/authenticated revoked).
-- The dashboard calls the functions below, which return small JSON totals,
-- never the raw rows (Supabase egress). No names, emails or phones here.
-- Safe to run more than once.

create table if not exists analytics_events (
  id            bigint generated always as identity primary key,
  at            timestamptz not null default now(),
  visitor_id    text not null,          -- random id in a first-party cookie (dj_vid)
  session_id    text not null,          -- random id, new after 30 minutes without activity
  type          text not null check (type in ('page_view', 'page_time', 'product_view', 'size_select', 'add_to_cart', 'begin_checkout', 'order_placed')),
  path          text,                   -- page path, no query string
  slug          text,                   -- product
  label         text,                   -- product name, for the dashboard
  size          text,
  value         numeric(10,2),          -- USD (cart line, checkout, order)
  duration_ms   integer,                -- page_time: visible time on the page since the last report
  new_visitor   boolean,                -- first visit of this browser (session start)
  source        text,                   -- session start: Instagram, Google Ads, Google (búsqueda), WhatsApp, Directo…
  referrer_host text,
  utm_source    text,
  utm_medium    text,
  utm_campaign  text,
  device        text,                   -- móvil / tablet / computadora
  country       text,                   -- from Vercel's IP geolocation (city level, no GPS)
  region        text,
  city          text
);

create index if not exists analytics_events_at on analytics_events (at);
create index if not exists analytics_events_session on analytics_events (session_id, at);

alter table analytics_events enable row level security;
revoke all on analytics_events from anon, authenticated;

-- One row per visit (session) that has events in [p_from, p_to).
create or replace function analytics_session_summary(p_from timestamptz, p_to timestamptz)
returns table (
  session_id text, visitor_id text, started timestamptz, ended timestamptz,
  source text, device text, country text, region text, city text, is_new boolean,
  pages bigint, landing text, exit_path text,
  viewed boolean, sized boolean, added boolean, checkout boolean, ordered boolean, order_value numeric
)
language sql stable set search_path = public as $$
  select e.session_id,
    min(e.visitor_id),
    min(e.at), max(e.at),
    coalesce((array_agg(e.source order by e.at) filter (where e.source is not null))[1], 'Directo'),
    coalesce((array_agg(e.device order by e.at) filter (where e.device is not null))[1], 'desconocido'),
    (array_agg(e.country order by e.at) filter (where e.country is not null))[1],
    (array_agg(e.region order by e.at) filter (where e.region is not null))[1],
    (array_agg(e.city order by e.at) filter (where e.city is not null))[1],
    coalesce(bool_or(e.new_visitor), false),
    count(*) filter (where e.type = 'page_view'),
    (array_agg(e.path order by e.at) filter (where e.type = 'page_view'))[1],
    (array_agg(e.path order by e.at desc) filter (where e.type = 'page_view'))[1],
    bool_or(e.type = 'product_view'),
    bool_or(e.type = 'size_select'),
    bool_or(e.type = 'add_to_cart'),
    bool_or(e.type = 'begin_checkout'),
    bool_or(e.type = 'order_placed'),
    coalesce(sum(e.value) filter (where e.type = 'order_placed'), 0)
  from analytics_events e
  where e.at >= p_from and e.at < p_to
  group by e.session_id
$$;

-- Everything the dashboard shows for a period, as one small JSON document.
-- p_areas: the delivery areas (config/barrios.ts), to group paid orders by area.
create or replace function analytics_dashboard(p_from timestamptz, p_to timestamptz, p_areas text[] default '{}')
returns jsonb
language sql stable set search_path = public as $$
with ev as (
  select * from analytics_events where at >= p_from and at < p_to
),
s as (
  select * from analytics_session_summary(p_from, p_to)
),
pv as (
  select path, count(*) as views from ev where type = 'page_view' and path is not null group by path
),
pt as (
  select path, sum(least(duration_ms, 1800000)) as ms from ev where type = 'page_time' and duration_ms > 0 group by path
),
ex as (
  select exit_path as path, count(*) as exits from s where exit_path is not null group by exit_path
),
pr as (
  select slug, max(label) as label,
    count(distinct session_id) filter (where type = 'product_view') as views,
    count(distinct session_id) filter (where type = 'size_select') as sized,
    count(distinct session_id) filter (where type = 'add_to_cart') as added
  from ev where slug is not null and type in ('product_view', 'size_select', 'add_to_cart')
  group by slug
),
o as (
  select o.total,
    case when o.delivery = 'pickup' then 'Retiro en tienda'
         else coalesce((select a from unnest(p_areas) a where o.address ilike '%' || a || '%' order by length(a) desc limit 1), 'Otra zona')
    end as area
  from orders o
  where o.status = 'paid' and o.created_at >= p_from and o.created_at < p_to
)
select jsonb_build_object(
  'totals', (select jsonb_build_object(
      'sessions', count(*),
      'visitors', count(distinct visitor_id),
      'pages', coalesce(sum(pages), 0),
      'avg_seconds', coalesce(round(avg(extract(epoch from ended - started))), 0),
      'bounces', count(*) filter (where pages <= 1),
      'new_visitors', count(distinct visitor_id) filter (where is_new)) from s),
  'sources_by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'source', source, 'sessions', n) order by day, source), '[]'::jsonb)
      from (select (started at time zone 'America/Panama')::date as day, source, count(*) as n from s group by 1, 2) x),
  'sources', (select coalesce(jsonb_agg(jsonb_build_object('source', source, 'sessions', n, 'added', a, 'ordered', od) order by n desc), '[]'::jsonb)
      from (select source, count(*) as n, count(*) filter (where added) as a, count(*) filter (where ordered) as od from s group by source) x),
  'visitors_by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'new', nw, 'returning', rt) order by day), '[]'::jsonb)
      from (select (started at time zone 'America/Panama')::date as day,
                   count(distinct visitor_id) filter (where is_new) as nw,
                   count(distinct visitor_id) filter (where not is_new) as rt
            from s group by 1) x),
  'locations', (select coalesce(jsonb_agg(jsonb_build_object('country', country, 'region', region, 'city', city, 'sessions', n, 'ordered', od) order by n desc), '[]'::jsonb)
      from (select country, region, city, count(*) as n, count(*) filter (where ordered) as od from s group by 1, 2, 3 order by 4 desc limit 30) x),
  'devices', (select coalesce(jsonb_agg(jsonb_build_object('device', device, 'sessions', n) order by n desc), '[]'::jsonb)
      from (select device, count(*) as n from s group by device) x),
  'pages', (select coalesce(jsonb_agg(jsonb_build_object('path', p.path, 'views', p.views,
                'avg_seconds', round(coalesce(pt.ms, 0) / 1000.0 / p.views), 'exits', coalesce(ex.exits, 0)) order by p.views desc), '[]'::jsonb)
      from (select * from pv order by views desc limit 40) p left join pt using (path) left join ex using (path)),
  'funnel', (select jsonb_build_object(
      'sessions', count(*),
      'viewed', count(*) filter (where viewed),
      'sized', count(*) filter (where sized),
      'added', count(*) filter (where added),
      'checkout', count(*) filter (where checkout),
      'ordered', count(*) filter (where ordered)) from s),
  'products_top', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'label', label, 'views', views, 'sized', sized, 'added', added) order by views desc), '[]'::jsonb)
      from (select * from pr where views > 0 order by views desc limit 20) x),
  'products_low', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'label', label, 'views', views, 'sized', sized, 'added', added) order by rate, views desc), '[]'::jsonb)
      from (select *, added::numeric / views as rate from pr where views >= 5 order by added::numeric / views, views desc limit 15) x),
  'orders', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(total), 0)) from o),
  'order_areas', (select coalesce(jsonb_agg(jsonb_build_object('area', area, 'orders', n, 'total', t) order by n desc), '[]'::jsonb)
      from (select area, count(*) as n, sum(total) as t from o group by area) x)
);
$$;

-- The most recent visits of a period (newest first), for the journeys list.
-- p_only: null (all), 'cart' (added to cart), 'checkout', 'order'.
create or replace function analytics_sessions(p_from timestamptz, p_to timestamptz, p_limit integer default 50, p_only text default null)
returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.started desc), '[]'::jsonb)
  from (
    select * from analytics_session_summary(p_from, p_to) s
    where p_only is null
       or (p_only = 'cart' and s.added)
       or (p_only = 'checkout' and s.checkout)
       or (p_only = 'order' and s.ordered)
    order by s.started desc
    limit least(greatest(p_limit, 1), 200)
  ) x
$$;

-- One visit, step by step.
create or replace function analytics_journey(p_session text)
returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'at', e.at, 'type', e.type, 'path', e.path, 'slug', e.slug, 'label', e.label, 'size', e.size,
      'value', e.value, 'seconds', round(e.duration_ms / 1000.0),
      'source', e.source, 'referrer_host', e.referrer_host, 'utm_campaign', e.utm_campaign,
      'device', e.device, 'region', e.region, 'city', e.city, 'new_visitor', e.new_visitor) order by e.at, e.id), '[]'::jsonb)
  from (select * from analytics_events where session_id = p_session order by at, id limit 500) e
$$;

-- Old events are deleted after ~13 months (the website calls this now and then).
create or replace function analytics_prune(p_days integer default 400)
returns void
language sql set search_path = public as $$
  delete from analytics_events where at < now() - make_interval(days => greatest(p_days, 30))
$$;

-- Only the website's server may call these (the public key must not read visits).
revoke all on function analytics_session_summary(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function analytics_dashboard(timestamptz, timestamptz, text[]) from public, anon, authenticated;
revoke all on function analytics_sessions(timestamptz, timestamptz, integer, text) from public, anon, authenticated;
revoke all on function analytics_journey(text) from public, anon, authenticated;
revoke all on function analytics_prune(integer) from public, anon, authenticated;
grant execute on function analytics_session_summary(timestamptz, timestamptz) to service_role;
grant execute on function analytics_dashboard(timestamptz, timestamptz, text[]) to service_role;
grant execute on function analytics_sessions(timestamptz, timestamptz, integer, text) to service_role;
grant execute on function analytics_journey(text) to service_role;
grant execute on function analytics_prune(integer) to service_role;
