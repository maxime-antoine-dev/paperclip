# The paperclip import format

A JSON format for bringing sources, topics and capsules into paperclip. A chatbot writes it
when you paste one of paperclip's prompts into a past conversation, and paperclip's library
export uses it too. It is read in the browser by `readImport` in
[`core/src/exchange.ts`](../core/src/exchange.ts). Change this page and that code together.

This page describes **version 1**.

## Where it is used

- **Import from a conversation**: in the library or a project's menu, choose **Import**
  (or **Import from a conversation**). paperclip shows three prompts: *Sources only*,
  *Sources and capsules*, and *A whole project*. Paste one into a ChatGPT or Claude
  conversation, then paste its answer back into paperclip, or choose a file holding it.
- **Library files**: **Export** on the library page downloads one. It opens in the same
  dialog on any paperclip server.
- **Not project files.** A project export (`"format": "paperclip-board"`) carries history,
  statuses and a trash. Import it from the projects page with **Import** instead.

Nothing comes in without a **preview**. There you untick what you don't want, fix a
source's fields, see which sources you already have, and pick where it all goes: your
library only, a project you can edit (and the topic for capsules without one), or a new
project. Items from a conversation arrive marked "to check" unless you untick that.

## The shape

```json
{
  "format": "paperclip-import",
  "formatVersion": 1,
  "title": "Optional: the title for a new project",
  "sources": [
    {
      "id": "s1",
      "kind": "article",
      "title": "The title as published",
      "authors": ["Last name, First name"],
      "year": 2019,
      "publishedIn": "Journal, newspaper or website",
      "publisher": "",
      "doi": "10.1000/xyz123",
      "isbn": "",
      "url": "https://…",
      "accessed": "2026-11-03",
      "pages": "12–34",
      "tags": ["attention"],
      "note": "Why it matters here, in one sentence.",
      "check": ""
    }
  ],
  "topics": [
    { "id": "t1", "title": "The hook", "blurb": "What this section does." }
  ],
  "capsules": [
    {
      "title": "Short and specific",
      "kind": "quote",
      "detail": "“The exact words.”",
      "source": "s1",
      "locator": "p. 12",
      "topic": "t1"
    }
  ]
}
```

At least one of `sources`, `topics` or `capsules` must be a list with something in it. A
bare list is read as a list of sources. Every field may be left out.

### Sources

| Field | Meaning |
|---|---|
| `id` | The file's own name for the source. Capsules use it in `source`. A library export writes the server's id, so importing your own export back matches each source to yours. |
| `kind` | `article` (scholarly), `news`, `book`, `chapter`, `report`, `statistics` (statistics and datasets), `web`, `video`, `audio` (podcast and audio), `interview`, `official` (law, ruling, standard), `social`, `image` (image or artwork), `thesis`, `other`. Left out or unknown, it is guessed from the DOI, ISBN and link, and marked as unsure. |
| `kindUnsure` | `true` when the kind is a guess nobody confirmed. |
| `title` | Required in practice: a source with no title and no link is refused when imported. |
| `authors` | One person or organisation per entry, written as you want it shown. A single string is accepted. |
| `year` | A number. `"2019"`, `"2019a"` and `"3 May 2019"` are read as 2019; `"n.d."` as none. |
| `publishedIn` | The journal, newspaper or website, or the book a chapter is in. |
| `publisher` | The publisher or institution. |
| `doi`, `isbn`, `url` | Identifiers. A DOI may be written as a `doi.org` link. |
| `accessed` | When a web page was read, as `YYYY-MM-DD`. |
| `pages` | The page range. |
| `tags` | A list of short words. |
| `note` | Private to you: never shown to people in a shared project. |
| `check` | What still needs verifying. |
| `visibility` | `friends` (the default) or `private` (**Hide from friends**). |
| `file` | In library exports only: `{ "name", "mime", "size" }` of the stored document. The document itself is not in the file. |

### Topics

| Field | Meaning |
|---|---|
| `id` | The file's own name for the topic. Capsules use it in `topic`. |
| `title` | Required. A topic with no title is skipped. |
| `blurb` | What the section does. |

### Capsules

| Field | Meaning |
|---|---|
| `title` | Required, unless `detail` is given: its first words then serve as the title. |
| `kind` | `event`, `quote`, `picture`, `study` (a finding by others), `external` (a graph or data by others), `analysis` (your own analysis), `figure` (your own graph or table), `text` (something to write), `idea` (an idea or a question). Common words are understood too ("quotation", "fact", "statistic"...). Unknown kinds become `idea`, with a note. |
| `detail` | The text: for a quote, the exact words. |
| `source` | The `id` of a source in this file. A source written out in full here, or a title, also works: paperclip then adds it to `sources`. |
| `locator` | Where in the source: a page, a section, a timestamp. |
| `topic` | The `id` of a topic in this file, or a topic title. A title that is not in `topics` becomes a new topic. Without a topic, a capsule goes to the topic picked in the preview. |

## How forgiving it is

paperclip reads what chatbots actually write:

- Text around the JSON, and code fences, are skipped. If several code blocks are present,
  the longest is tried first.
- Trailing commas and curly quotes around keys and values are repaired.
- Other names for the same field are understood: `type` for `kind`, `author` or `creators`
  for `authors`, `journal`, `website` or `container-title` for `publishedIn`, `link` or
  `URL` for `url`, `keywords` for `tags`, `notes` or `abstract` for `note`, `references`
  or `bibliography` for `sources`, `sections` for `topics`, `items` or `cards` for
  `capsules`. CSL dates (`"issued": { "date-parts": [[2019]] }`) give the year.
- A problem with one item never blocks the others: it becomes a note in the preview that
  names the item and the field (`Source 3 (“A blog post”): The year "soon" is not a year.`).
- A file written for a newer version is read, and its unknown fields are ignored, with a
  note.

## Limits

At most 2000 sources, 199 topics and 5000 capsules per import. Text fields have the same
limits as in the app (a source title is at most 500 characters, a capsule title 160).

## Versions

`formatVersion` changes only for a change that an older reader would misread. Adding an
optional field does not change it.

| Version | Since | Change |
|---|---|---|
| 1 | Lot 2 | The first version. |
