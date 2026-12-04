# Personal 2026 NFR fantasy league

The unlisted route is `/fantasy-nfr`. It has no incoming navigation or sitemap links and carries noindex metadata. Anyone with the direct link can view the league and create teams without logging in. Editing an existing team requires its browser ownership cookie or an existing admin session. Qualifier loading, name refresh, and league locking require the existing admin allowlist. Names and picks never go to browser local storage.

## Supabase setup

1. Run `supabase/fantasy-nfr-schema.sql` in the existing Supabase project's SQL editor. This enables RLS with no public policies and revokes anon/authenticated access.
2. Reuse the existing admin configuration: `SUPABASE_SERVICE_ROLE_KEY` and `NEWS_ADMIN_EMAILS`. Never prefix the service role key with `NEXT_PUBLIC_`. No fantasy-specific key is needed. Set `NEXT_PUBLIC_SUPABASE_URL` to the same project as the service role key.
3. Restart the server or redeploy. Open `/fantasy-nfr`. Players can enter teams immediately. For management, expand League admin; an existing news admin session is reused automatically, or sign in with the same admin email and password. The page uses the existing `/api/admin/news/login` endpoint and `rodeodaily.newsAdminToken` session storage key. Expired or unauthorized sessions are cleared and require signing in again. Sign-out also clears the shared news admin session.
4. Load and freeze qualifiers before Round 1, then save named teams. All eight events must return fifteen distinct contestants/ranks before the snapshot can be saved. Confirm the feed matches the final pre-NFR standings; contestant prices cannot be changed from the UI after freezing.

## Game behavior

Eight picks: BB, SW, TRHD, TRHL, SB, TD, GB, BR. Prices are `(16 - rank) * $10,000`, with a $650,000 inclusive cap. Different players may pick the same contestant. Names must be unique ignoring case. Teams can be edited before locking; there is no deletion interface.

Server enforces lock at December 3, 2026, 5:45 p.m. America/Los_Angeles (`2026-12-04T01:45:00Z`). Earlier manual locking persists in Supabase. No UI unlock, substitutions, extras, or tie breakers. Do not alter the deadline to admit late picks in the real league.

Leaderboard refresh reads the existing NFR results proxy. Scores sum each selected athlete's posted Payoff in round groups 1–10 and explicit average groups 0/average/avg. Team roping pays each selected contestant their reported payout. Season earnings, qualification bonuses, and summary groups are excluded. Equal totals share rank. Missing results are not fabricated. NFR requests bypass browser, application, and CDN caches; the checked time is not a guarantee that upstream results are final. Verify the actual average group key against the feed when payouts are posted.

Supabase uses revision-filtered updates to avoid overwriting another device's changes. A conflict requires refreshing before saving. The service role key stays server-side; admin management actions verify the Supabase token and existing `NEWS_ADMIN_EMAILS` allowlist server-side. Public reads omit ownership hashes. Newly created teams are associated with a random HttpOnly SameSite cookie; its hash is stored in the existing state JSON. Older teams remain admin-editable only. No additional SQL is required.

## Verification

TypeScript check and focused scoring/roster-validation tests were run locally. Supabase end-to-end saving requires the SQL and server credentials above; this checkout contains neither a linked Supabase project nor service-role credentials.

## Refreshing corrected qualifier names

Open League admin and choose Refresh qualifier names. This works even after teams lock. It fetches current standings directly, bypassing the site proxy cache, and matches by event and contestant ID. Saved roster names update, and an optional canonical contestantId is recorded for result matching. Team objects, saved pick IDs, rank, cost, and lock state remain unchanged. Legacy WPRA standings-row IDs match the feed’s explicit standings ID, while canonical IDs match contestant IDs. Missing IDs retain their original names. No matching by rank or position is performed. All names used by team displays come from this roster, so corrected names appear in existing teams automatically. Failed event fetches cause no write. Revision checks prevent overwriting concurrent team entries.

## Results dashboard

The leaderboard sits above team entry and rules. Overall and round leader cards, shared-place ranking, gaps to the leader, name search, editable-team filtering, and expandable lineups use the existing payout feed. Lineups include contestant contribution bars and an eleven-period earnings grid. Movement compares cumulative standings before and after a selected round; average-only views omit movement. The event-results view shows posted score/time, payout, and which teams picked the contestants.

Results fetch the latest data on each page load. There is no timed polling or automatic refresh on focus, visibility return, or reconnection. Manual refresh is available. Requests never overlap and time out after 12 seconds. Failed fetches retain the last successful snapshot and show an error. Periods without posted rows display Pending. Partially posted events may still have incomplete earnings. NFR API responses use no-store for browsers and CDN layers, and each browser/upstream request uses a fresh query key to bypass older cached entries. Upstream posting can still delay payouts; the dashboard does not claim a round is final. The league team list can be updated using Refresh league.

Validation includes TypeScript, focused leaderboard math tests (ties, rank movement, average aliases, summary exclusion, pending periods, team roping, integer-cent arithmetic), and desktop/mobile browser checks with temporary sample data. Temporary preview data/routes are removed before delivery.

The name refresh reports changed and unmatched counts. Legacy barrel-racing picks retain their original IDs and receive a separate `contestantId` for NFR payout matching. The leaderboard, contribution breakdown, and picked-by display all resolve that alias. No SQL migration is required because the field lives within the existing JSON roster. Run `node --test tests/fantasy-qualifiers.test.cjs` for regression coverage.

The NFR average, round results, and projections view fetches fresh data on page load and when changing event or view. Manual refresh preserves a round the user selected. Regression checks: `node --test tests/live-nfr.test.cjs tests/live-results.test.cjs`.

## Known upstream Round 1 bull-riding payout omission

The NFR feed reported zero for places 1–5 despite valid rides, while places 6–7 carried payouts including ground money. `app/lib/nfr-payouts.ts` supplements only the verified 2026 Round 1 identities, places, and scores. Amounts use the official 2026 payout schedule plus $456.78 ground money per qualified ride; the official recap confirms Hutchings at $34,350.03, and the positive API payouts for places 6/7 corroborate that ground money. Both source URLs are recorded in the module.

The correction is shared by the NFR API and general rodeo detail response, so event tables, fantasy totals, and other result views agree. Positive API amounts always take precedence. No average or future-round payouts are inferred. Corrected rows link to the official report. No database change is required. Regression coverage is in `tests/nfr-payouts.test.cjs`.
