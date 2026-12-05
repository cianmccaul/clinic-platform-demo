# Credits

## Stock shop pictures

Every picture in the demo's stock shop (`public/stock/*.webp`) is a studio-style 3D render made for this demo. None is a photo, and none comes from a supplier or manufacturer. They show no brands, logos or printed words.

| | |
| --- | --- |
| **Source** | Rendered for this demo by `scripts/stock-renders/` (models in `scene.js`, built from simple shapes) |
| **Author** | Made for the Northbank Physio demo in this repository |
| **Licence** | Made for this repository: no third-party rights. Drawn with [three.js](https://threejs.org) (MIT licence); three.js isn't shipped with the site |
| **Look** | One seamless warm-grey backdrop (`#f4f2ee`), the same studio lighting, soft shadow and camera for every item, 800 × 800 WebP |

To draw them again: `npm i --no-save three@0.170.0`, then `node scripts/stock-renders/render.mjs`.

| Picture | Shown for |
| --- | --- |
| `couch-roll.webp` | Couch roll, 50cm |
| `pillow.webp` | Disposable pillow covers (and the sample *Disposable Headrest Covers* page) |
| `towel.webp` | Hand towels, white |
| `towel-grey.webp` | Bath towels, grey |
| `cover.webp` | Fitted couch cover, teal |
| `tape-blue.webp` | Kinesiology tape, blue |
| `tape-beige.webp` | Kinesiology tape, beige |
| `tape-white.webp` | Rigid strapping tape; foam underwrap |
| `bandage.webp` | Cohesive bandage |
| `tub.webp` | Ultrasound gel, 5 litre |
| `gel-bottle.webp` | Shockwave coupling gel, 250ml |
| `bottle.webp` | Massage lotion, 1 litre pump |
| `sanitiser.webp` | Hand sanitiser, 500ml |
| `gloves.webp` | Nitrile gloves, medium |
| `gloves-purple.webp` | Nitrile gloves, large |
| `mask.webp` | Face masks, type IIR |
| `apron.webp` | Disposable aprons |
| `wipes.webp` | Surface disinfectant wipes; alcohol skin wipes |
| `band-yellow.webp` | Exercise band, light |
| `band-red.webp` | Exercise band, medium |
| `band-green.webp` | Exercise band, heavy |
| `putty.webp` | Hand therapy putty, soft |
| `roller.webp` | Foam roller, 45cm |
| `ball.webp` | Massage ball, 8cm |
| `needles.webp` | Acupuncture needles |
| `sharps.webp` | Sharps bin, 1 litre |
| `ice.webp` | Instant ice packs |
| `hotpack.webp` | The sample *Reusable Hot & Cold Gel Pack* page (Paste link) |
| `electrodes.webp` | TENS electrode pads |
| `box.webp` | The sample *Adjustable Dumbbell Set* page (Paste link) |

### Why renders, not photos

The plan was real photos under a free licence. When these were made (4 December 2026), the free photo libraries couldn't be reached from the machine that built the demo: Wikimedia Commons and Flickr refused every image download (HTTP 429), Pexels refused the connection (HTTP 403), and Unsplash has no search without an API key. So the pictures are renders instead, made to look like product photos rather than clip-art.

### Swapping in real photos

Each picture can be replaced by a photo saved under the same name in `public/stock/`, with nothing else to change. To keep the shop looking like one set:

- **Licence:** public domain, CC0, the [Unsplash licence](https://unsplash.com/license) or the [Pexels licence](https://www.pexels.com/license/) only. Never a supplier's or manufacturer's photo.
- **No brands:** no visible logos, brand names or packaging print.
- **Same look:** the item alone on a plain white or light background, square crop, the item filling about two thirds of the frame.
- **Format:** 800 × 800 WebP, quality about 80 (each well under 100 KB).
- **Record it here:** add a row to the table below with the source page, author and licence, and change the line above that says every picture is a render.

| Picture | Search for | Photo source | Author | Licence |
| --- | --- | --- | --- | --- |
| `couch-roll.webp` | paper towel roll white background | | | |
| `pillow.webp` | folded white pillowcase | | | |
| `towel.webp` | folded white towels stack | | | |
| `towel-grey.webp` | folded grey towels stack | | | |
| `cover.webp` | folded teal bed sheet | | | |
| `tape-blue.webp` | blue kinesiology tape roll | | | |
| `tape-beige.webp` | beige kinesiology tape roll | | | |
| `tape-white.webp` | white athletic tape roll | | | |
| `bandage.webp` | elastic bandage roll | | | |
| `tub.webp` | white plastic tub with lid | | | |
| `gel-bottle.webp` | ultrasound gel bottle | | | |
| `bottle.webp` | white pump bottle lotion | | | |
| `sanitiser.webp` | hand sanitizer pump bottle | | | |
| `gloves.webp` | blue nitrile gloves | | | |
| `gloves-purple.webp` | purple nitrile gloves | | | |
| `mask.webp` | surgical face mask white background | | | |
| `apron.webp` | disposable plastic apron | | | |
| `wipes.webp` | disinfectant wipes canister | | | |
| `band-yellow.webp` | yellow resistance band | | | |
| `band-red.webp` | red resistance band | | | |
| `band-green.webp` | green resistance band | | | |
| `putty.webp` | therapy putty | | | |
| `roller.webp` | foam roller | | | |
| `ball.webp` | spiky massage ball | | | |
| `needles.webp` | acupuncture needles | | | |
| `sharps.webp` | sharps container | | | |
| `ice.webp` | instant cold pack | | | |
| `hotpack.webp` | hot cold gel pack | | | |
| `electrodes.webp` | TENS electrode pads | | | |
| `box.webp` | cardboard box white background | | | |

## Type

Inter, by Rasmus Andersson and the Inter Project Authors, under the SIL Open Font License 1.1 (`app/fonts/OFL.txt`), self-hosted.

## Reception TV pictures

The six built-in picture slides (`public/tv-slides/1.jpg` to `6.jpg`, 1920 × 1080) are each a navy panel with a headline beside a free photo. The panels, headlines and layout were made for this demo by `scripts/tv-slides/make.cjs`. The photos are public domain (CC0 1.0), from rawpixel's public-domain collection, found through [Openverse](https://openverse.org). They were chosen to show no logos, brand marks or printed words (two first picks were swapped for this: a shoe with a sportswear logo and a clinic photo with a branded knee sleeve). None shows a real clinic, and no-one in them is connected to Northbank, which is fictional.

| Slide | Photo | Source | Licence |
| --- | --- | --- | --- |
| `1.jpg` Back to running | *Jogging forest* | [rawpixel.com/image/6032727](https://www.rawpixel.com/image/6032727/photo-image-public-domain-trees-green) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `2.jpg` Sports massage | *Massage Therapy* | [rawpixel.com/image/5969862](https://www.rawpixel.com/image/5969862/massage-therapy) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `3.jpg` Pediatric physio | *Kids running forest* | [rawpixel.com/image/6032687](https://www.rawpixel.com/image/6032687/photo-image-public-domain-kids-person) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `4.jpg` Keep moving | *Free old couple walking together* | [rawpixel.com/image/5903561](https://www.rawpixel.com/image/5903561/photo-image-public-domain-free-couple) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `5.jpg` Stretch it out | *Yoga Stretch* | [rawpixel.com/image/5970308](https://www.rawpixel.com/image/5970308/yoga-stretch) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `6.jpg` Book online | *Free woman cycling countryside photo* | [rawpixel.com/image/5917609](https://www.rawpixel.com/image/5917609/image-public-domain-person-woman) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

CC0 asks for no credit; it's given here anyway. The photos were used at the 1,024-pixel width rawpixel serves without an account, so they are a little soft on a large screen. A sharper copy saved over the same file names needs nothing else changed.

## Reception TV radio

The TV's radio plays one bundled file, `public/tv-radio/northbank-calm.mp3`, under the made-up station name *Northbank Calm*. It is never a real radio station. The demo refuses any other stream address (`core/tv.ts`, `BUNDLED_STREAMS`).

The file is three piano recordings, levelled to the same loudness (−20 LUFS), joined with two seconds of silence, mono, 64 kbit/s, 14 minutes. All three are from the [Musopen](https://musopen.org) collection on the Internet Archive and were released into the public domain (CC0 1.0). The compositions, by Frédéric Chopin, are public domain too.

| Order | Piece | Source | Licence |
| --- | --- | --- | --- |
| 1 | Chopin, Nocturne in C minor, B. 108 | [archive.org/details/parso-0376f076666a403745bbb1c79277856a9f5ef9d4](https://archive.org/details/parso-0376f076666a403745bbb1c79277856a9f5ef9d4) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 2 | Chopin, Nocturne in G major, Op. 37 No. 2 (Olga Gurevich, for Musopen) | [archive.org/details/parso-1c53a71e4ef6f47591ab605d801bc3780b27824a](https://archive.org/details/parso-1c53a71e4ef6f47591ab605d801bc3780b27824a) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 3 | Chopin, Nocturne in F minor, Op. 55 No. 1 | [archive.org/details/parso-2baabd827af86a852bb54f058dbceba9edc4ec00](https://archive.org/details/parso-2baabd827af86a852bb54f058dbceba9edc4ec00) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

The plan was FreePD's royalty-free music, but FreePD had closed when the demo was made (December 2026), and Wikimedia Commons refused downloads (HTTP 429).
