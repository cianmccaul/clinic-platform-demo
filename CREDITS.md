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
