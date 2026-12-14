# Buckling-spring keyboard recordings

Twelve short recordings of an IBM buckling-spring keyboard: five of a key going down and one of it coming up, and a press and a release each for Space, Enter, and Backspace. They are the **Electric** sound of Typewriter sounds (Settings → Writing → Typewriter sound), which is off unless the writer turns it on.

Recorded by Thomas Lai for [kbsim](https://github.com/tplai/kbsim) (`src/assets/audio/buckling/`), copyright (c) Thomas Lai, under the MIT License: [`LICENSE.txt`](LICENSE.txt) is kbsim's `LICENSE.md`, unchanged (from commit `ba103f3b0afa9dab80447aa2e7e2ed80b6bd80e4`). The app serves it at `/licenses/kbsim.txt`, and the Third-party licences help page links it.

These files are the WAV copies (mono, 16-bit PCM, 44.1 kHz) in the pack `packs/ibm-buckling-spring.zip` of [clackety](https://github.com/hunvreus/clackety) (MIT; commit `d18575637fa92100cc059c7fb77e4b1f337a9303`; SHA-256 of the zip `ed11e534aee8a0818874cf9ed301a3ef3ee152da6c539a7287e699228a9fedc9`), which took them from [Thock Soundpacks](https://github.com/kamillobinski/thock-soundpacks). The pack's `config.json` names the author (`tplai`), the licence (MIT), and which file is which key; that mapping is `CLIPS` in `apps/web/scripts/key-sound.mjs`. Downloaded on 2026-12-14. None of clackety's code is used. The files are unmodified:

| File | What | SHA-256 |
|---|---|---|
| `1.wav` | a key, down | `314ccfe47478c411b17c6c0aadcda3dff4b812997dbb7d2e1944397b361407e6` |
| `2.wav` | a key, down | `7d165654289081b3c60e55fd9035b160babf20752b7c4144abecb8d1c7842fbf` |
| `3.wav` | a key, down | `75c7542953e24235c5e53b3e286e7e851637d4af149aee52ccbaf6433d954b64` |
| `4.wav` | a key, down | `f1fa7070536021add8c074f446a498be80b2d778ab524fdfcc2150e03b95f725` |
| `5.wav` | a key, down | `beb4840cdbf765aa3b837635886f80b85bbbf62b4f3131c95c7e740cbda307aa` |
| `101.wav` | a key, up | `550f65da05bfea55a10c804fb9cdd472d971d2d99a002dac2c2e36eae82a5e64` |
| `201.wav` | Space, down | `d932a700ab8c3dd38c24ac8f3579767feabc4bfe7db659a07fc73ee80aacc08a` |
| `251.wav` | Space, up | `d555a0813ff18729d441777ddfa800aa5736d3c05e65e6f5e53f4e649fcd01e8` |
| `301.wav` | Enter, down | `23490cb82cde40c3ccc2cac233c2c10382d8c14fe708ab8ea1488954812d0200` |
| `351.wav` | Enter, up | `32b321e683ffd6bae3b48ef34d836c8851fda60ca8c2f1137cb9a7a986d4ffc0` |
| `401.wav` | Backspace, down | `f3431c04e7d086d57c2af99e192751cff79434b040beda1adbde2800fbecd81a` |
| `451.wav` | Backspace, up | `d54c4b3d7f1c24597c8b2ecca1bbe6f9d268dc36cc258536d2add17a24949ed3` |
| `LICENSE.txt` | kbsim's licence | `1603fe1e3aa5011bfc8b3810b1cd8a31ce14c128344db4da1a37fc0bfae71c30` |

The app never reads these files. `node apps/web/scripts/key-sound.mjs` cuts the silence before each strike, fades both ends, and writes the samples into `apps/web/app/editor/sounds/buckling-spring.ts`, which is committed; `apps/web/test/key-sound-recordings.test.ts` fails if that file and these recordings no longer agree.
