# Home page images

The home page (`/`) shows a logo, one large hero picture and three gallery pictures. Until real
photos are added, each one shows a built-in illustration from `placeholders/`.

**To add a real photo, save it in this folder (`app/public/img/`) with the exact file name below.** It
replaces the illustration automatically; nothing else needs to change. To go back to the
illustration, delete the file.

| File name | Where it shows | Size (pixels) | Shape | Notes |
|---|---|---|---|---|
| `logo.svg` | Top bar of every page, browser tab icon | square, at least 64 × 64 | 1 : 1 | Replace the built-in placeholder file with the real logo. Keep the name `logo.svg`. An SVG stays sharp at every size. |
| `hero.jpg` | Large picture beside the welcome text | 1600 × 1000 | 16 : 10 (landscape) | The main picture: the building, a classroom or the play area. |
| `gallery-1.jpg` | First picture in the row below "Our centres" | 1200 × 900 | 4 : 3 (landscape) | Caption: "Play and discovery" |
| `gallery-2.jpg` | Second gallery picture | 1200 × 900 | 4 : 3 (landscape) | Caption: "Time outdoors" |
| `gallery-3.jpg` | Third gallery picture | 1200 × 900 | 4 : 3 (landscape) | Caption: "Stories and art" |

Tips:

- **JPEG only for the photos, with names exactly as above** (lowercase, `.jpg`). Keep each file under about 400 KB: export at 75–85% quality.
- Pictures of another shape are cropped from the centre to fit, so keep the important part in the middle.
- **Do not use photos where children can be recognised** unless every family has given written permission for public use. This page is public. Rooms, play areas, toys, art and the building are safe choices.
- The captions and the picture descriptions for screen readers (the `alt` text) are in `app/public/index.html`. Change them there if the new pictures show something different.
- Everything is served from this site. Never link pictures or fonts from other websites: the security policy blocks them.

How it works: `app/server.js` locally, and the rewrites in `app/vercel.json` when hosted, answer a request for `/img/hero.jpg` and the gallery pictures with the illustration from `placeholders/`, but only while the real file is missing. A real file always takes precedence.
