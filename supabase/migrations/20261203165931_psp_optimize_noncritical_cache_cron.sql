SELECT cron.alter_job(jobid, schedule := '*/2 * * * *') FROM cron.job WHERE jobname='psp-v424-tracked-link-stats-cache' AND schedule='* * * * *';
SELECT cron.alter_job(jobid, schedule := '*/4 * * * *') FROM cron.job WHERE jobname='psp-v425-admin-team-cache-warmer' AND schedule='*/3 * * * *';
