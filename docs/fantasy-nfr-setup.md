# Personal 2026 NFR fantasy league

The unlisted route is `/fantasy-nfr`. It has no incoming navigation or sitemap links and carries noindex metadata. The route shell is reachable without authentication; all league data and mutations require the shared access key. Names and picks never go to browser local storage.

## Supabase setup

1. Run `supabase/fantasy-nfr-schema.sql` in the existing Supabase project's SQL editor. This enables RLS with no public policies and revokes anon/authenticated access.
2. Set `SUPABASE_SERVICE_ROLE_KEY` and `FANTASY_ADMIN_KEY` in server environment variables. The access key must have at least 24 characters. Never prefix either key with `NEXT_PUBLIC_`. Set `NEXT_PUBLIC_SUPABASE_URL` to the same project as the service role key.
3. Restart the server or redeploy. Open `/fantasy-nfr` and enter the shared key. It is held in memory for the tab's lifetime; reload requires entering it again.
4. Load and freeze qualifiers before Round 1, then save named teams. All eight events must return fifteen distinct contestants/ranks before the snapshot can be saved. Confirm the feed matches the final pre-NFR standings; contestant prices cannot be changed from the UI after freezing.

## Game behavior

Eight picks: BB, SW, TRHD, TRHL, SB, TD, GB, BR. Prices are `(16 - rank) * $10,000`, with a $650,000 inclusive cap. Different players may pick the same contestant. Names must be unique ignoring case. Teams can be edited before locking; there is no deletion interface.

Server enforces lock at December 3, 2026, 5:45 p.m. America/Los_Angeles (`2026-12-04T01:45:00Z`). Earlier manual locking persists in Supabase. No UI unlock, substitutions, extras, or tie breakers. Do not alter the deadline to admit late picks in the real league.

Leaderboard refresh reads the existing NFR results proxy. Scores sum each selected athlete's posted Payoff in round groups 1–10 and explicit average groups 0/average/avg. Team roping pays each selected contestant their reported payout. Season earnings, qualification bonuses, and summary groups are excluded. Equal totals share rank. Missing results are not fabricated. The existing proxy's CDN caching policy controls freshness; the retrieved time is not a guarantee that upstream results are final. Verify the actual average group key against the feed when payouts are posted.

Supabase uses revision-filtered updates to avoid overwriting another device's changes. A conflict requires refreshing before saving. The service role key stays server-side; the shared key grants all league editing access and should be shared only with the league operator.

## Verification

TypeScript check and focused scoring/roster-validation tests were run locally. Supabase end-to-end saving requires the SQL and server credentials above; this checkout contains neither a linked Supabase project nor service-role credentials.
