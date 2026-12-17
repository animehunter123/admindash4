
# 066 — bm25: Ranking That Respects Obsession

## Concept

bm25(fts_table) ranks FTS5 matches by relevance, best (most negative in SQLite's convention aside) matches first when ordered ascending.

## Task

MATCH returns the right bookmarks in a useless order. Rank them with bm25() so the bookmark whose title and text are really about Rust beats the one mentioning it once, then re-run with column weights so title matches count ten times body matches and compare the podium.

## Starter

```sql
-- bookmark_fts with one rust-obsessed row and one passing mention
-- TODO: SELECT title, bm25(bookmark_fts) AS score ... ORDER BY score;
-- TODO: retry with bm25(bookmark_fts, 10.0, 1.0, 1.0) weighting title
```

## Hints

- ORDER BY bm25(bookmark_fts) is the standard ranking idiom — lower scores are better matches here.
- Pass column weights to bm25() to make title hits outrank body hits.
- Documents mentioning the term many times in a short text rank above one mention in a novel.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


