# search

The search across projects (lot 6): the capsules that match some words, or `#tags`, in
every project you are a member of. A board has its own search box, which filters what is
on screen; this is the page that looks everywhere at once.

The matching is core's ([`core/src/search.ts`](../../../core/src/search.ts)), the same the
board's search box runs, so a capsule found here is found there too:

- the query is split into words and `#tags`, without case or accents;
- a capsule matches when **every word** is in its title, text, detail, notes, source line
  or date, or in the title or authors of the library source it cites, and **every tag**
  starts one of its tags (`#hous` finds `#housing`).

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/search?q=` | signed in | `SearchCapsulesQuery` |

## Queries

- `SearchCapsulesQuery`: reads the boards of the live projects you are a member of (any
  role), most recently changed first, and answers the matching capsules in each board's
  order (topic by topic, down each topic), with the project, the capsule's kind, status,
  tags, date and topic, and a snippet of its text or detail as plain words (its Markdown
  read, 160 characters). At most 100
  hits; `more` says there were others. An empty query answers nothing. The query is cut at
  200 characters.

There is no index: a person's projects are few and each board is read whole (at most
5 MB), so a search is a handful of reads. An index (SQLite FTS) is worth it when someone
has hundreds of projects; the route would not change.
