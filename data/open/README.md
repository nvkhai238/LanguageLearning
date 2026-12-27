# Open sources used by the site

`scripts/data/fetch-open.mjs` downloads both repositories at the commits below and writes the compact files in this folder.
`scripts/data/generate.mjs` has Codex (or Claude, with `ENGINE=claude`) write the Vietnamese parts, and `scripts/data/build.mjs` checks everything and writes `public/data` and `public/media`.

## ielts-prep

- Source: https://github.com/Luxshan2000/ielts-prep, folder `content/core-en`, commit `b0987410f4510d67447daf81fad18f8d31e13c08`
- Licence: CC0-1.0 (stated in `content/core-en/manifest.json` and in the project README; the software itself is MIT and is not used here)
- Files here: `exams.json` (12 reading and 7 listening tests), `writing.json` (102 tasks), `speaking.json` (108 sets), `svg/` (maps and one diagram)
- Changes:
  - Tests: converted to our format; forms and tables that the source repeats in every question are printed once; names and days in answers got their capitals back; question numbers were drawn on the diagram and overlapping labels moved on three maps; nine questions were reworded or lost a wrong accepted answer (`CORRECTIONS` in `scripts/data/open.mjs`); the English notes were replaced by Vietnamese explanations written by Codex.
  - Writing: one sample answer chosen by level, its language and data errors corrected (`fixes` in `data/generated/open-writing-*.json`); title, outline and phrase meanings written by Codex and Claude.
  - Speaking: at most four questions kept per Part 1 card, one sample answer chosen by level, phrase meanings written by Codex and Claude.
- The tests are practice material written for that project. They are not past papers and have no link with the IELTS partners.

## Word Atlas

- Source: https://github.com/designfuchen/word-atlas, commit `707b475535483e45dacb65643fb7a13e445ac693`
- Licence: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
- Credit: Word Atlas contributors, CC BY 4.0
- Used: `words.json` here (English glosses, collocations, word families, synonyms, levels, US phonetics), the small pictures in `public/media/words`, and the US recordings of the added words, which the browser loads from GitHub
- Changes: Chinese text removed; collocations, families, synonyms and pictures that do not fit the sense on our card were dropped; definitions, Vietnamese meanings and examples of the added words were written by Codex and Claude.
- `public/media/covers`: 130 of its pictures at their original size, copied by hand as topic covers (list in `src/lib/covers.ts`).
- Word Atlas says that its texts, pictures and recordings were made with AI models and checked automatically, not entry by entry.

## Listening audio and timing

`listening-timing/` and `public/media/listening` are made from the ielts-prep scripts (CC0-1.0) by `scripts/data/listening-audio.py` with the Kokoro speech model (Apache-2.0).

## Current speaking topics

`speaking-topics.json` holds short topic names in our own words, with the pages that report them. No question or cue card wording was kept. The January 2027 entries are forecasts published before that season began. The lessons on these topics (`data/generated/trending-*.json`) are original texts by Codex.

## Not used

Nothing comes from IELTS Bro (all rights reserved, no automated access) or from Cambridge IELTS books.
