-- 2 PASSIONS — remplacement des flux non accessibles lors du test réseau.

update public.watch_sources
set enabled = false,
    last_error = 'Flux bloqué ou URL non-RSS lors du test initial.'
where feed_url in ('https://www.liberation.fr/rss/','https://www.lefigaro.fr/rss');

insert into public.watch_sources
  (name, feed_url, publisher, topic, enabled, check_interval_minutes, created_by)
values
  ('20 Minutes — À la une','https://www.20minutes.fr/feeds/rss-une.xml','20 Minutes','Médias',true,30,(select id from public.profiles where role='administrator' limit 1)),
  ('France Inter — Actualité','https://www.radiofrance.fr/franceinter/rss','France Inter','Médias',true,30,(select id from public.profiles where role='administrator' limit 1)),
  ('L’Humanité — Actualité','https://www.humanite.fr/feed','L’Humanité','Médias',true,30,(select id from public.profiles where role='administrator' limit 1)),
  ('La Croix — À la une','https://www.la-croix.com/feeds/rss/site.xml','La Croix','Médias',true,30,(select id from public.profiles where role='administrator' limit 1)),
  ('Actu.fr — Actualité','https://actu.fr/rss.xml','Actu.fr','Médias',true,30,(select id from public.profiles where role='administrator' limit 1))
on conflict (feed_url) do nothing;
