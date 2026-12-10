-- Un seul run « running » par connexion. Avant de poser l'index, on résout
-- d'éventuels doublons hérités de la fenêtre de course SELECT + INSERT :
-- seul le run le plus récent est conservé, les autres sont marqués périmés.
-- Aucune synchronisation légitime en cours n'est interrompue.
UPDATE "bankSyncRuns" r
SET "status" = 'failed', "finishedAt" = now(), "errorCode" = 'BANK_SYNC_STALE'
WHERE r."status" = 'running'
  AND EXISTS (
    SELECT 1
    FROM "bankSyncRuns" r2
    WHERE r2."connectionId" = r."connectionId"
      AND r2."status" = 'running'
      AND r2."startedAt" > r."startedAt"
  );--> statement-breakpoint
CREATE UNIQUE INDEX "bank_sync_runs_running_connection_idx" ON "bankSyncRuns" USING btree ("connectionId") WHERE "bankSyncRuns"."status" = 'running';
