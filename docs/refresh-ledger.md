# Refresh data ledger

One row per `Refresh data` workflow run from 12 October 2026. Source for the run list:
`gh run list --workflow refresh-data.yml`. Failure detail is from the run jobs, and from the
bodies of PR 128, issue 127 and PR 131. The 9 November row is from the run's steps and its
commit, read on 10 November 2026; the 16 November row the same way, read on 18 November 2026; the 23 November row from the run log, read on 27 November 2026.

| Date (UTC) | Outcome | Failing step | Fix PR | Issue |
|---|---|---|---|---|
| 2026-10-12 | success | (none) | (none) | (none) |
| 2026-10-19 | success | (none) | (none) | (none) |
| 2026-10-26 | failure | Transform DHSC adult social care tables (new finance edition header labels); restore put back `asc-dashboard.json` but not its manifest, so Test the refreshed data failed and nothing was committed. Parked on `data/refresh-failed-2026-10-26-1505`. | [PR 128](https://github.com/tompickup23/ukdemographics/pull/128) (merged 27 October 2026): every secondary restore step also restores that ingest's manifest | [Issue 127](https://github.com/tompickup23/ukdemographics/issues/127) |
| 2026-11-02 | failure | Transform DHSC adult social care tables still failed on the 2025 to 2026 finance workbook labels. After PR 128 the restore kept the committed ASC file and its manifest, so the other five datasets passed the tests and were committed; the final Fail if the refreshed data failed the tests step turned the run red because ASC was skipped. | [PR 131](https://github.com/tompickup23/ukdemographics/pull/131) (merged 2 November 2026): accept the new DHSC finance workbook schema and update the current ASC finding figures | (none; issue 127 covers the 26 October failure) |
| 2026-11-09 | success | (none). All six ingests passed, so no restore step ran. The run was scheduled for 08:00 and started at 18:34. It committed `39d5f0c`: stop and search, the SEN dashboard, and the manifests for stop and search, births, TB, Council Taxbase, adult social care and SEN. | (none) | (none for the refresh). The MP list check in the same run opened [issue 156](https://github.com/tompickup23/ukdemographics/issues/156), a party change for one seat that needs an independent source. [Issue 127](https://github.com/tompickup23/ukdemographics/issues/127) is still open, although its fix merged and this run passed. |
| 2026-11-16 | success | (none). All six ingests passed, so no restore step ran. The run was scheduled for 08:00 and started at 18:12. It committed `c1ee115`: stop and search, the SEN dashboard, and the manifests for stop and search, births, TB, Council Taxbase, adult social care and SEN. The deploy it dispatched (run 43927316550) finished at 18:29. | (none) | (none for the refresh). The MP list check rewrote the body of [issue 156](https://github.com/tompickup23/ukdemographics/issues/156) with the Members API read of 16 November: still one seat, Upper Bann. [Issue 127](https://github.com/tompickup23/ukdemographics/issues/127) is still open after two green runs. |
| 2026-11-23 | failure | Test the refreshed data: `tests/section-dates.test.ts` expected the Council Taxbase register date in `release-calendar.json` (`2026-01-21`, the 2025 edition's revision) to equal `lastUpdated` in the refreshed `council-tax-spd.json` (`2026-11-18`). All six ingests passed. The fetch had correctly picked up MHCLG's Council Taxbase 2026 in England, first published 18 November 2026; the register row is kept by hand and still named the 2025 edition. The run started at 19:59 and parked its data on `data/refresh-failed-2026-11-23-2004`. | The PR from `fix/ctb-2026-edition`: the 2026 workbook and manifest, and the register row moved to the 2026 edition with MHCLG's provisional November 2027 date for the next one. | [Issue 172](https://github.com/tompickup23/ukdemographics/issues/172) |

Runs: [12 Oct](https://github.com/tompickup23/ukdemographics/actions/runs/38285538782),
[19 Oct](https://github.com/tompickup23/ukdemographics/actions/runs/39277809059),
[26 Oct](https://github.com/tompickup23/ukdemographics/actions/runs/40345189613),
[2 Nov](https://github.com/tompickup23/ukdemographics/actions/runs/41496977826),
[9 Nov](https://github.com/tompickup23/ukdemographics/actions/runs/42675269074),
[16 Nov](https://github.com/tompickup23/ukdemographics/actions/runs/43926329336),
[23 Nov](https://github.com/tompickup23/ukdemographics/actions/runs/45254621567).

## Datasets refreshed by hand

These are not run by the `Refresh data` workflow. One row per edition taken into the repository. `docs/REFRESH.md` gives the commands and what to read in each diff.

| Output | Source edition | Published | Raw file sha256 (first 12) | Taken in | Next release |
|---|---|---|---|---|---|
| `migration-flows.json` | ONS, Long-term international migration, provisional: year ending June 2026, Tables 7a to 7d | 26 November 2026 | `589660bb050a` (the held `ltim-ye-jun-2026-nov2026publication.xlsx`, as recorded in `ons-ltim.json`) | Session A draft, [PR 184](https://github.com/tompickup23/ukdemographics/pull/184), 2 December 2026 | 27 May 2027 |
| `visa-holder-paye.json` | Home Office, Visa holder earnings, employment and Income Tax statistics, year ending March 2026 | 26 November 2026 | `9b4bc0629612` | 2 December 2026 | To be confirmed |
| `uc-immigration-status.json` | DWP, Universal Credit immigration status and nationality statistics: April 2022 to August 2026 | 17 November 2026 | `2120d4fee22a` | 2 December 2026 | 16 February 2027 |
| `migrant-journey.json` | Home Office, Migrant journey: 2025 report, MJ_D01 | 21 May 2026 | `b30f3a40ad17` | 2 December 2026 | 21 May 2027 |

## Changes after the 2 November run

The 2 November failure opened no issue, because only a test failure opened one. From 4 November 2026 the workflow keeps one open `refresh-failed` issue, "Data refresh: an ingest failed", for any fetch or transform failure. It quotes the end of each failed step's log and closes when all six ingests pass. Stop and search became a secondary ingest like the other five. Its fetch now reads robots.txt, sends the neutral user agent, makes one request per file with no retry and records a manifest. A local replay on 4 November 2026 had data.police.uk answer HTTP 429 to 5 of 92 back-to-back requests, so requests are now spaced two seconds apart. `docs/REFRESH.md` describes every step.
