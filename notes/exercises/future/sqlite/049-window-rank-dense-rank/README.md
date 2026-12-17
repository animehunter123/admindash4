
# 049 — Gold, Gold, Silver — or Bronze?

## Concept

RANK() leaves gaps after ties while DENSE_RANK() does not; both rank rows within partitions.

## Task

The most-visited bookmarks leaderboard has ties, and the team is arguing about whether two golds mean the next is silver or bronze. Produce a per-folder ranking showing RANK() and DENSE_RANK() side by side on data with an exact tie, and note in a comment which one a podium display should use.

## Starter

```sql
-- bookmarks(title, folder_id, visit_count) with deliberate ties
-- TODO: SELECT RANK() OVER (...), DENSE_RANK() OVER (...) side by side
```

## Hints

- Two rows tied at rank 1 make the next RANK 3 but the next DENSE_RANK 2.
- Rank partitions the same way ROW_NUMBER does — by folder, ordered by visit_count descending.
- Decide which behavior a leaderboard should have before choosing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


