# Third-party notices

## Music backend

The music backend in `server/` uses [kugoumusicapi](https://github.com/MakcRe/KuGouMusicApi),
the Node.js Kugou API core used by [MoeKoe Music](https://github.com/MoeKoeMusic/MoeKoeMusic).
It is installed from a pinned commit (MIT License); a copy of the license is in
[`LICENSES/kugoumusicapi.txt`](LICENSES/kugoumusicapi.txt).

MoeKoe Music itself is licensed under GPL-2.0. This repository does not include
MoeKoe Music client code; it only uses the MIT-licensed core library and follows
the same device-registration / anonymous `free_part` behaviour for compatibility.
MoeKoe Music is an independent project and is not affiliated with this site.

The backend depends on `express` (MIT) and the transitive dependencies declared
in `package-lock.json`. Those packages are installed at deploy time and are not
vendored into this repository.


This repository keeps its third-party footprint small. These notices are kept
for transparency; they do not turn the site's own code or writing into
open-source material.

## Fonts

The Latin font files in `assets/fonts/` are distributed under the SIL Open Font
License, Version 1.1. License texts are included next to the font files.

| Family | Copyright | Source | License |
| --- | --- | --- | --- |
| Space Grotesk | © 2020 The Space Grotesk Project Authors | [floriankarsten/space-grotesk](https://github.com/floriankarsten/space-grotesk) | `OFL-SpaceGrotesk.txt` |
| Instrument Sans | © 2022 The Instrument Sans Project Authors | [Instrument/instrument-sans](https://github.com/Instrument/instrument-sans) | `OFL-InstrumentSans.txt` |
| JetBrains Mono | © 2020 The JetBrains Mono Project Authors | [JetBrains/JetBrainsMono](https://github.com/JetBrains/JetBrainsMono) | `OFL-JetBrainsMono.txt` |

The files were copied from the existing Field Notes blog's local font folder
(`yunmo-universe.github.io/fonts`). They are loaded locally; the site does not
request fonts from a third-party CDN at runtime.

## Images and brand assets

The following assets are from 云墨's own public repositories and are used here
for the personal site:

- `assets/img/mark.png`, `assets/img/avatar.png`, `assets/img/og-fieldnotes.png` —
  from [yunmo-universe.github.io](https://github.com/YUNMO-universe/yunmo-universe.github.io)
- `assets/img/project-blogstudio.webp` —
  from [yunmo-blog-studio](https://github.com/YUNMO-universe/yunmo-blog-studio)
- `assets/img/project-learnharness.webp`, `assets/img/project-learnharness-home.webp` —
  from [learnharness-mobile](https://github.com/YUNMO-universe/learnharness-mobile)
- Album artwork used in the initial music queue is fetched from Kugou Music's
  image CDN and is used only as player artwork for the corresponding tracks.

All other illustrations — the night sky canvas, mountain outlines, orbit rings,
record discs, the KnoStack knowledge map, the grain overlay, icons, and the
generated Open Graph card — are produced by this repository's HTML, CSS, SVG,
Canvas and build-time image work.

## Kugou Music endpoints

The music page is an independent, non-commercial experiment. It uses Kugou
Music's public web endpoints:

- `songsearch.kugou.com/song_search_v2` for search
- `m.kugou.com/app/i/getSongInfo.php?cmd=playInfo` for playable URLs
- `kugou.com` pages for outbound listening links

The page does not log in, does not proxy audio, does not offer downloads, and
does not bypass paywalls or account restrictions. Music, album artwork, and any
related trademarks remain the property of their respective rights holders. The
interfaces are unofficial and may change or be withdrawn at any time.

## Design references

The site's visual direction was informed by:

- [Kirameku](https://github.com/Xinghongia/Kirameku) — MIT-licensed full-stack
  personal blog, specifically its starry / glass aesthetic and music page.
- [spring_blogs](https://github.com/RRTiamo/spring_blogs) — a personal archive /
  life-notes front end, specifically its warm editorial pacing and archival feel.

No source code, stylesheets, or assets from these repositories were copied into
this site. The implementation, layout, copy, and illustrations were written
separately.

## System typefaces

Large Chinese headings use the reader's locally installed serif stack
(`Noto Serif SC`, `Songti SC`, `STSong`, `SimSun`, fallback serif). These fonts
are not distributed with the site.
