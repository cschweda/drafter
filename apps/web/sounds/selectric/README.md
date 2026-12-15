# IBM Selectric II recordings

Thirty-six short clips of an IBM Selectric II typewriter: fourteen letters, eight of the space bar, and fourteen line ends (with `key-11.wav`, fifteen). They are the **Electric** sound of Typewriter sounds (Settings → Writing → Typewriter sound), which is off unless the writer turns it on. Backspace plays `space-04.wav`, the carrier stepping with no letter struck. A Selectric's key makes its sound going down, so there are no recordings of keys coming up.

## Source

Cut from **"Typewriter, IBM Selectric II"** by **secretmojo**, <https://freesound.org/people/secretmojo/sounds/224012/>, dedicated to the public domain under **CC0 1.0** ([`LICENSE.txt`](LICENSE.txt), the dedication's legal code from <https://creativecommons.org/publicdomain/zero/1.0/legalcode.txt>, SHA-256 `a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499`). The app serves it at `/licenses/selectric-ii.txt`, and the Third-party licences help page links it. CC0 asks for nothing; the credit here and on that page is a courtesy.

The recordist's note: an old Selectric II with correcting tape, recorded with a TASCAM DR-05 about 12 inches above the roller, rolling paper in, typing a few paragraphs, and rolling it out. Its bell is broken, so there is no bell.

The clips are cut from Freesound's high-quality preview of it, `224012_82274-hq.mp3` (<https://cdn.freesound.org/previews/224/224012_82274-hq.mp3>, 48 kHz stereo, 2:02.9; SHA-256 `07a7b323775cc6dd85b66282913afec9291afa6b0af4b1c8174b11f1809e857d`), downloaded on 2026-12-15. `node apps/web/scripts/selectric-cut.mjs <that file>` (it needs ffmpeg) decodes it to mono 16-bit PCM at 44.1 kHz and copies each clip out unchanged; where each starts and how long it is are `CUTS` in that script, and in the table below. The maintainer chose them by ear on 2026-12-15 from candidates found by their loudness. The numbers keep their places, so a gap is a clip that went: spaces 05, 07, 08, and 12 were chosen too, but were next to silent beside the rest.

| File | What | Starts at | Length | SHA-256 |
|---|---|---|---|---|
| `key-01.wav` | a letter | 17.680 s | 160 ms | `272051e4f11a81164e0497fcf93385ac2d7a8eac72f3ea72b6cabadc165cde04` |
| `key-02.wav` | a letter | 25.040 s | 175 ms | `143f07d2081222365916a772ceb7eb054a47c1cb58d7d33064f04b8bbef7b28c` |
| `key-03.wav` | a letter | 26.040 s | 185 ms | `8128e4f6e3b6899a66fbd5e38b7ff4ed9235435d8a505c28b6939e826bdcc42d` |
| `key-04.wav` | a letter | 30.025 s | 170 ms | `7a666362e56bfced7f791d8b88658a404e66ddad694692d5a4a7d54c47a201df` |
| `key-05.wav` | a letter | 30.215 s | 150 ms | `20b7cb6167ba8fcdb3bdaf58e059072099e70a6a09378b3376d1bc16a1f8bb48` |
| `key-06.wav` | a letter | 30.690 s | 170 ms | `89ad08c69ec854ff303693a2edce0d792765faa3301c985e95c21da8cb9f6084` |
| `key-07.wav` | a letter | 31.755 s | 165 ms | `83ca547e057fab9b76a52e9f368347d58a3589d45d892769c1b977775b2c0d45` |
| `key-08.wav` | a letter | 31.950 s | 170 ms | `38c92b790238547e64d970f508d4295b423eac8c0b2ba27f9de3d690b1c063ed` |
| `key-09.wav` | a letter | 37.835 s | 170 ms | `ef0eca5c1bc33ca3cb7d044312eb0948fa66857667f07a3ab1127848a42f2a87` |
| `key-10.wav` | a letter | 38.175 s | 165 ms | `e8d6d98a0e281b96f8b61207554c02c9ded4cbfff19ad6311aaf4b831d5d9ff6` |
| `key-11.wav` | a letter; the end of a line too | 38.590 s | 170 ms | `f96d433755d1e51bad1ff46d9c94712105c4416267876e4ec97394b00d385c0b` |
| `key-12.wav` | a letter | 40.785 s | 175 ms | `49b81117202c552e65369a2a5cee6b6c3022ffcc5ba5bca9229881e62518a3a9` |
| `key-13.wav` | a letter | 45.705 s | 175 ms | `711b7029891d38543de63477fe0bb37866fb79173db24feb4f5ae80822c141a9` |
| `key-14.wav` | a letter | 49.955 s | 180 ms | `e9ffbaf9e71bb1a840bd5e9a1b9cfca633b47186f640c3a2ff717a42a5f37a5c` |
| `return-01.wav` | the end of a line | 24.210 s | 130 ms | `5d353be7efd4957b487a5c7eec185ec624998b12f1a321e0df18508dce7d85fd` |
| `return-02.wav` | the end of a line | 35.795 s | 135 ms | `6fa6cb534643dae5e96e64aa51c8142372ecab0c85170b2810c1119856f2e97b` |
| `return-03.wav` | the end of a line | 41.280 s | 135 ms | `493d1f5a499d025cc7d1b9525fc6ba43157d07d50ebc5032e1a95378d0541b93` |
| `return-04.wav` | the end of a line | 47.360 s | 115 ms | `6512943750fe5a881e10e989e4b68b1e984e30d4891016feb1b8ce9cafd708f2` |
| `return-05.wav` | the end of a line | 49.085 s | 110 ms | `cbd791ac79c4314f2472c87bed2110a0654199323a82318d93a887c71121794a` |
| `return-06.wav` | the end of a line | 51.045 s | 115 ms | `d40dfb510d9c845694cbf5774722faa1de26603ce52baf548b9e93916a44435e` |
| `return-07.wav` | the end of a line | 63.850 s | 135 ms | `13b00711a2dc5273d9118d1289bef51859d90431677f1571092441acc1b66d3c` |
| `return-08.wav` | the end of a line | 68.500 s | 105 ms | `37d6c3b3fab0f4bb225f542a8530affeaa6ef0658d3a63dc1293b7b41ce5100e` |
| `return-09.wav` | the end of a line | 78.400 s | 470 ms | `18f5de3fcd93faeefe19d9bcc38441528e20f28690ebb778721edec9ca88eddd` |
| `return-10.wav` | the end of a line | 84.380 s | 200 ms | `1b2abf34d1dfaae8ac27fb09d35a99482334f44aecdde1e76b9805ec3d3e804c` |
| `return-11.wav` | the end of a line | 86.185 s | 115 ms | `cf1639ef343aefdeebf0f16db9517c9e8dc82fcbc5e6171f036e47cd929c2be0` |
| `return-12.wav` | the end of a line | 96.240 s | 135 ms | `7d63adced5b590339d8b1dd3fedd87bc1f349508ead7f34b2c619fd41a804baa` |
| `return-13.wav` | the end of a line | 102.630 s | 110 ms | `699ba2a646fceb66457e3e0a3c8ff02cf7131b180fe92fdab8a7560d641bf330` |
| `return-14.wav` | the end of a line | 107.020 s | 115 ms | `19388ea149edbb299af5b7b604588fbc62845eff924b7cd6f1d31d2797323e7f` |
| `space-01.wav` | the space bar | 16.050 s | 90 ms | `870c69ffb0b55a16985ccd8cd4ef0642b7203df37cde16849cc7e708e675cc53` |
| `space-02.wav` | the space bar | 17.485 s | 145 ms | `93d332b16a279e33b178cee49e44517fd3916245ed8297b237a59c69dff5edbf` |
| `space-03.wav` | the space bar | 42.080 s | 135 ms | `f0941ab2115b8179bbd3c53ae06c4e5d2b418f86b93d8e9cde0709d7483322de` |
| `space-04.wav` | the space bar; Backspace too | 48.225 s | 100 ms | `aebf945bcc5dc9c039f889090267e05f13467d2747bc0b3d15b2d5af34d66fe1` |
| `space-06.wav` | the space bar | 64.545 s | 95 ms | `4fb2808332cb4b9bd9386e16335914eafdbfd46c9fa35361977b93fdd8962387` |
| `space-09.wav` | the space bar | 75.730 s | 110 ms | `f97d1e81efa7dd860a8da4d2ec20dfb5c57fb405bedc8ba3d4b5ed3d7ca80518` |
| `space-10.wav` | the space bar | 82.900 s | 110 ms | `9c7881c300180f6919b70cd80eeda906f84a1b17f0d93513d41a09f11607bb6a` |
| `space-11.wav` | the space bar | 90.385 s | 140 ms | `c53123ed6f4221f14636d35e352ec3a66cb366eea1f862d29549cb40933011a7` |

The app never reads these files. `node apps/web/scripts/key-sound.mjs` cuts the quiet before each strike, fades both ends (15 ms out, so the motor's hum doesn't stop on a click), raises every clip by the same amount until the loudest peaks just under full scale, and writes the samples into `apps/web/app/editor/sounds/selectric.ts`, which is committed; `apps/web/test/key-sound-recordings.test.ts` fails if that file and these clips no longer agree.
