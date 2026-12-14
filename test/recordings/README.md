# 実物の音叉の録音（テストの素材） / Recordings of real forks

日本語 | [English](#english)

ここには実物の音叉の録音（WAV）を置きます。`node test/run.js` は、ここにある WAV をすべて同じエンジンで測ります（11 節）。録り方と結果の読み方は、トップの [README の「実物の音叉での確認」](../../README.md#実物の音叉での確認) にあります。

## 置くもの

- `名前.wav`：録音。ページの「録音も残す（WAV）」で保存したものがいちばん確実です（測定に使うのと同じ音を加工せずに残し、公称周波数や設定をファイルの中に書き込みます）。ほかの録音アプリを使うなら、雑音抑制や自動音量をオフにし、圧縮しない WAV（16 ビット以上）で保存してください。
- `名前.json`（任意だが推奨）：同じ名前で、録音の条件を書きます。

名前は英数字と `-` `_` だけにします。例：`nichion-ss440-20261220-1530-near.wav`

## JSON の項目

```json
{
  "fork": "日本音叉 ステンレス 440 Hz",
  "material": "ss304",
  "fnom": 440,
  "strikes": 24,
  "interval_s": 12,
  "room_T_C": 22.4,
  "mic": "スマートフォン内蔵マイク、音叉から 20 cm",
  "striker": "ゴムハンマー",
  "notes": "箱の中で 40 分なじませてから。叩く以外はさわっていない",
  "sigma_check": false
}
```

| 項目 | 使い道 |
|---|---|
| `strikes` | 叩いた回数。書いてあると、テストで「打撃の検出が 1.2 倍以下、測定値が 90 % 以上」を確かめます |
| `sigma_check` | `true` なら、2 階差分のばらつき ÷ σ が 0.6〜1.6 かも確かめます。温度が十分に安定していた録音だけに付けます |
| `material`, `a` | 周波数のばらつきを温度（mK）に換えて表示するのに使います。`material` は `steel`, `ss304`, `ss420`, `al`。`a` は ppm/K で直接指定 |
| `fnom`, `range`, `skip`, `Tmax`, `fc2`, `sustain` | 測定の設定。ページで録音したファイルなら書かなくても中の値が使われます。書けばそちらが優先 |
| ほか | 記録用（テストでは使いません） |

## 大きさ

48 kHz・16 ビット・モノラルで 1 分あたり約 5.8 MB です。GitHub は 50 MB を超えるファイルに警告し、100 MB を超えると受け付けないので、1 本 8 分ほどまでにしてください（20 回 × 12 秒なら 4 分です）。

---

## English

Recordings (WAV) of real forks go here. `node test/run.js` measures every WAV in this folder with the same engine (section 11). How to record and how to read the result: ["Checking with a real fork" in the main README](../../README.en.md#checking-with-a-real-fork).

### What to put here

- `name.wav`: the recording. Saving it with the page's "Also keep a recording (WAV)" is the surest way (it keeps the same sound the measurement uses, unprocessed, and writes the nominal frequency and settings into the file). With another recording app, turn off noise suppression and auto gain, and save uncompressed WAV (16-bit or more).
- `name.json` (optional, recommended): the conditions of the recording, under the same name.

Use only letters, digits, `-` and `_` in names, e.g. `nichion-ss440-20261220-1530-near.wav`.

### JSON fields

| Field | Used for |
|---|---|
| `strikes` | how many times the fork was struck. When given, the tests check strike events ≤ 1.2× and readings ≥ 90 % of it |
| `sigma_check` | when `true`, the second-difference scatter ÷ σ must also be within 0.6–1.6. Only for recordings whose temperature was really steady |
| `material`, `a` | to show the frequency scatter as temperature (mK). `material` is `steel`, `ss304`, `ss420` or `al`; `a` gives ppm/K directly |
| `fnom`, `range`, `skip`, `Tmax`, `fc2`, `sustain` | measurement settings. A file recorded by the page carries its own; values here take precedence |
| others (`fork`, `interval_s`, `room_T_C`, `mic`, `striker`, `notes`) | for the record (not used by the tests) |

### Size

48 kHz, 16-bit mono takes about 5.8 MB per minute. GitHub warns about files over 50 MB and refuses files over 100 MB, so keep each recording under about 8 minutes (20 strikes × 12 s is 4 minutes).
