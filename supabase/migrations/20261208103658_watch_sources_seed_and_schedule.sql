-- 2 PASSIONS — préconfiguration des sources de veille et planification
-- Migration additive et idempotente.

insert into public.watch_sources
  (name, feed_url, publisher, topic, enabled, check_interval_minutes, created_by)
values
  ('Franceinfo — À la une','https://www.franceinfo.fr/titres.rss','Franceinfo','Médias',true,30,(select id from public.profiles where role='administrator' limit 1)),
  ('Mediapart — Articles','https://www.mediapart.fr/articles/feed','Mediapart','Médias',true,30,(select id from public.profiles where role='administrator' limit 1)),
  ('Libération — À la une','https://www.liberation.fr/rss/','Libération','Médias',true,30,(select id from public.profiles where role='administrator' limit 1)),
  ('L’Obs — À la une','https://www.nouvelobs.com/a-la-une/rss.xml','L’Obs','Médias',true,30,(select id from public.profiles where role='administrator' limit 1)),
  ('Ouest-France — En continu','https://www.ouest-france.fr/rss-en-continu.xml','Ouest-France','Médias',true,30,(select id from public.profiles where role='administrator' limit 1)),
  ('La Dépêche — Actualité','https://www.ladepeche.fr/rss.xml','La Dépêche','Médias',true,30,(select id from public.profiles where role='administrator' limit 1)),
  ('Le Figaro — RSS','https://www.lefigaro.fr/rss','Le Figaro','Médias',true,30,(select id from public.profiles where role='administrator' limit 1)),
  ('HuffPost — France','https://www.huffingtonpost.fr/feeds/index.xml','HuffPost','Médias',true,30,(select id from public.profiles where role='administrator' limit 1)),
  ('France 24 — Français','https://www.france24.com/fr/rss','France 24','Médias',true,30,(select id from public.profiles where role='administrator' limit 1)),
  ('RFI — Français','https://www.rfi.fr/fr/rss','RFI','Médias',true,30,(select id from public.profiles where role='administrator' limit 1))
on conflict (feed_url) do nothing;

-- Le job ne fait rien tant que le secret service_role_key n'existe pas dans Vault.
-- Il commence automatiquement dès que ce secret est ajouté.
select cron.schedule(
  '2-passions-watch-sources',
  '*/30 * * * *',
  $job$
    select net.http_post(
      url := 'https://pveodrhzvstvoywaytul.supabase.co/functions/v1/watch-sources',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || secret.decrypted_secret
      ),
      body := '{"force":false}'::jsonb,
      timeout_milliseconds := 20000
    )
    from vault.decrypted_secrets as secret
    where secret.name = 'service_role_key';
  $job$
);
