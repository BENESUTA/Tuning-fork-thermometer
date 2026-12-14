# Tuning-Fork Thermometer

[日本語](README.md) | English

**Live page: <https://benesuta.github.io/Tuning-fork-thermometer/>**
(published with this repository's GitHub Pages; open it in a browser and it works right away.)

A tuning fork's frequency shifts slightly with temperature: about −0.01 %/K for a steel fork (roughly −90 to −120 ppm/K), or about 0.044 Hz per kelvin for an A440 fork.
This tool turns that small effect around. It measures the fork's frequency with high resolution from the phase of a beat, and converts it into **the temperature of the fork** with a calibrated temperature curve.

The frequency measurement is the complex beat-phase estimation of the [Harmonic Beat Frequency Meter (Tuner-v2)](https://github.com/BENESUTA/Tuner-v2), rebuilt for measuring the temperature of a tuning fork.
The tool is a single HTML file (`index.html`): no server-side processing and no external libraries.

## Features

- **High resolution**: for each strike, the frequency is a maximum-likelihood estimate over the whole decaying sound. With a sound 40 dB above the noise floor ringing for a few seconds, the statistical scatter is about 10⁻⁵ Hz (below 0.001 K for a steel A440 fork).
- **Honest error bars**: the frequency error (1σ) is computed from the noise floor measured by "noise-only" channels on both sides of the fork. The temperature error is shown split into "meas." (scatter caused by noise) and "cal." (calibration points and curve model).
- **Calibration**: a single point is enough to begin; with more points the temperature coefficient and the curvature (quadratic term) are estimated too. With only two points, the uncertainty from the unknown curvature is included in the ±.
- **The device clock error cancels**: frequencies are referred to the device clock, which is off by some tens of ppm, but calibrating on the same device cancels this. On another device, "One-point correction" re-aligns it.
- **Automatic strike segmentation**: each strike is detected and measured on its own, skipping the disturbed part right after it. A level that keeps swelling and fading (the fork turning) does not split it. Temperature changes during a strike and phase steps from re-strikes or movement are detected too.
- **Nearby tones are subtracted**: a steady sound right next to the fork (±0.4–3.6 Hz: a hum harmonic, a loudspeaker, another instrument) is found and subtracted before measuring, and shown on screen. A sound that does not decay is not taken as a struck fork and is not recorded.
- **Record**: the temperature of each strike is shown as a chart and a table, and can be saved as CSV.

## How to use

1. Open the live page <https://benesuta.github.io/Tuning-fork-thermometer/>. Opening a local copy of `index.html` also works.
2. Under "Fork and calibration", set the fork's **nominal frequency** (e.g. 440 Hz) and **material**. Several forks can be registered.
3. Choose "Mic" in the top bar, press "Start" and strike the fork.
   - Stand the fork in a holder or on a resonance box, or ring it on a table, close to the microphone, and **keep it still while it rings**.
   - The screen is kept on while measuring (where the browser supports it).
4. Add calibration points (see "Calibration" below).
5. From then on, just strike the fork: a temperature is shown and recorded for every strike.

There are three inputs.

- **Test signal**: a synthesized virtual fork with the temperature coefficient of the material chosen for the current fork (−100 ppm/K for steel) and a curvature of 0.2 % of that (−0.2 ppm/K² for steel, around 20 °C), +150 ppm off its nominal frequency, recorded by a device whose clock runs +25 ppm fast. You can change the true temperature, its rate of change, the strike interval, the decay, the noise, mains hum, a swelling level and a nearby tone. Without calibration the temperature is off; take calibration points with the true temperature as the reference and watch it come right (the "True" button fills in the true temperature).
- **Mic**: captured with echo cancellation, noise suppression and auto gain turned off. Browser permission is required. The microphone can be chosen from a list. With "Also keep a recording (WAV)" on, the same sound the measurement uses is kept unprocessed as 16-bit WAV and can be saved after you stop (up to 15 minutes; see "Checking with a real fork" below).
- **Audio file**: a recording of a fork is measured with the same processing as the microphone. With "Process quickly" on, it does not wait in real time. Frequencies are referred to the file's sample rate, so they include the clock error of the recording device.

### Calibration

1. Put a trusted thermometer next to the fork and let both settle (a metal fork can take tens of minutes to reach the surrounding temperature).
2. Strike and measure the fork a few times.
3. Enter the thermometer's reading as "Reference temperature" and its uncertainty as "Thermometer uncertainty", then press "Use as calibration point". The mean of the latest 1, 3 or 5 readings becomes a calibration point. You are warned if those readings disagree in temperature.
4. Repeat at other temperatures. **Three or more points spanning the range you measure** is ideal.

| Points | How the temperature is found | Typical uncertainty |
|---|---|---|
| none | nominal frequency taken as the value at 20 °C, material coefficient | about ± 10 K (fork-to-fork variation and the device clock) |
| 1 | from that point, with the material coefficient (±25 %) | grows away from the point |
| 2 | coefficient measured; curvature assumed 0 ± 0.3 ppm/K² (steel) | ±0.1–0.2 K remains even between the points |
| 3 or more | coefficient and curvature measured | set by the calibration points (0.01 K is possible) |

"Shape of the curve" can normally stay at "Auto (curvature estimated)". "Straight line" fixes the curvature at 0; "Quadratic" fits it with no prior assumption (3+ points).

**One-point correction**: on another device or at another sample rate, the device clock error changes. Measure at a known temperature, then press it: the shape of the curve is kept and the frequency of every calibration point is re-aligned. Fork data can be moved to another device with "Export" and "Import" (JSON).

**Set baseline**: takes the current value as a baseline and shows the temperature difference from it. Calibration offsets cancel in the difference, so this is useful for following small relative changes.

### Material

A fork's temperature coefficient of frequency is roughly ½ × (temperature coefficient of Young's modulus + linear thermal expansion). The material gives the coefficient used with 0 or 1 calibration points and the prior knowledge for the fit. **With two or more calibration points, the coefficient is set by the measurement.**

| Material | Typical coefficient | Basis / how to tell |
|---|---|---|
| Steel (carbon steel) | about −100 ppm/K | a steel fork drops by about 0.01 % per °C |
| Stainless, barely magnetic (austenitic, such as 304) | about −210 ppm/K | modulus coefficient −4.0 to −4.8×10⁻⁴/K (NIST measurements), expansion 15–17 ppm/K |
| Stainless, magnetic (martensitic, such as 420) | about −125 ppm/K | modulus coefficient about −2.6×10⁻⁴/K (from values at 20–200 °C), expansion 10.5 ppm/K |
| Aluminium alloy | about −200 ppm/K (rough) | varies a lot between alloys |
| Custom coefficient | the value you enter | when you have a coefficient measured some other way |

If you do not know which stainless steel your fork is, try a magnet. Old measurements (NIST, 1928) report that stainless steel may not quite return to its previous state after a temperature cycle, so cycling the fork through its working range a few times before calibrating is a good idea.

The name a fork starts with (such as "A440 (steel)") follows its frequency and material. Once you type a name, it is kept.

### Language

Japanese and English are supported; switch with the button at the top right. The first view follows the browser's language, and the choice is remembered. Append `#ja` or `#en` to the URL to open in that language.

### What the screen shows

| Item | Content |
|---|---|
| Fork temperature | temperature with its 1σ uncertainty (meas. / cal. breakdown), frequency, difference from the baseline, state of the current strike, signal level (dB above the noise floor), temperature change during the strike, sensitivity (Hz/K), nearby tone (a steady tone found and subtracted: its offset from the fork, and its level in dB relative to the fork in that reading) |
| Temperature record | the temperature of each strike; bars are the measurement scatter (1σ). With the test signal, the true temperature is drawn dotted |
| This strike | level, and what is left of the beat phase after turning it back at the measured frequency. Flat means a constant frequency; a bow means a temperature change; a step means a re-strike or movement |
| Spectrum | spectrum of the input with its noise floor, the search range and the frequency being followed |
| Readings | time, temperature, frequency, errors, length used, SNR and notes (phase step, temperature change, nearby tone…) for each strike. Temperatures are recomputed with the current calibration. Save as CSV (with columns for the nearby tone's offset and level) |

Every section opens and closes from its heading, and the state is remembered. Forks, calibration points, readings (up to 2000) and settings are kept in the browser (localStorage).

### Settings

| Setting | Default | When to change it |
|---|---|---|
| Search range | ±3 % of nominal | narrower when hum or another sound is nearby; "Strongest sound (auto)" for a fork of unknown nominal frequency |
| Ignore after a strike | 1 s | longer if you strike hard or the start of a strike disagrees with the rest; shorter for forks that die away fast. Use the same value for calibrating and measuring |
| Longest single reading | 30 s | sounds that keep ringing are cut into pieces of this length; shorter to follow changes of a sustained tone closely |
| Beat bandwidth | ±4 Hz | narrower when hum is very close; wider when the frequency moves a lot |
| Measure sustained tones | off | for tones that keep sounding without being struck, such as an electrically driven fork. When off, a sound that does not decay is not taken as a struck fork and is not recorded |

## Accuracy and error sources

| Source | Typical size | What to do |
|---|---|---|
| Noise (statistical error) | below 0.001 K in good conditions | shown as "meas."; quiet room, close to the microphone |
| Device clock error | tens of ppm (several kelvin) | cancels when calibrated on the same device; after changing device, use one-point correction |
| Curvature with a 2-point calibration | ±0.1–0.2 K between the points | calibrate at 3 or more temperatures |
| Movement of fork or microphone (Doppler effect) | about 0.3 K per 1 cm/s (steel A440) | keep still while it rings |
| Body heat, temperature differences inside the fork | depends | let it settle; if you hold it, hold the very end of the stem briefly |
| Striking, resonance box | depends | strike the same way when calibrating and measuring |
| Swelling level (the fork turning, reflections) | does not split strikes; the error stays nearly honest even at 60 % | nothing to do (but movement brings the Doppler effect) |
| A steady sound next to the fork (±0.4–3.6 Hz) | subtracted, little effect left | if “Nearby tone” shows one, stop its source if you can |
| Sounds that keep changing, such as speech | cannot be subtracted; more scatter | measure when it is quiet |
| Temperature change of the device itself | shifts its clock slightly | keep the device near its calibration temperature |

The ± shown is 1σ (about 68 %). What is measured is the temperature of the fork itself, not of the surrounding air.

## How it works

1. **Make a beat**: multiplying the fork's sound by a reference sine of almost the same frequency leaves a slow "beat" turning at the difference frequency. It is taken on two channels, cos and sin (a complex number), so the direction of rotation is known. The sound is first slowed down within a wide ±200 Hz band and decimated to about 2 kHz, then a 4th-order Butterworth filter of ±4 Hz keeps only the neighbourhood of the fork, decimated to about 50 Hz.
2. **Noise floor**: four "noise-only" channels with the same filter sit at ±75 Hz and ±109 Hz from the fork. The noise floor is the mean of the middle two of the four, so hum or another sound in any one channel has little effect.
3. **Strike detection and segmentation**: either of the following starts a new strike. The part right after a strike is skipped, and the sound until it sinks into the noise makes one reading.
   - **Phase**: the beat's phase jumps within 0.1 s away from the prediction from its own rotation, by more than 10°, more than 5 times the noise, and more than 3 times the largest amount by which a jump of the last 2.5 s exceeded its own noise. The level is not looked at. Noise alone does not raise the bar; only a regular wobble (a beat) does.
   - **Level**: the 0.1 s power exceeds its maximum over the last 3 s (up to 0.25 s ago) by 3 dB (9 dB within 2.5 s of a strike), since a ringing fork only decays. The past levels are first carried forward to now along the fork's own decay (its rate from the readings so far, estimated on the safe side and at most 6 dB over 3 s), so a soft re-strike a few seconds after a hard strike is not missed.

   Both ask whether something exceeds its own recent maximum, so a level that keeps swelling and fading (the fork turning, reflections) does not split the measurement. Earlier versions also split on the level change itself (the change of the complex amplitude within 0.1 s); with a swell of 30 % or more the strikes kept re-triggering and no reading came out.
4. **A steady tone next to the fork**: for every reading, the beat is shifted so the fork sits at 0 Hz and its spectrum (Blackman–Harris window) is searched for strong lines at ±0.4–3.6 Hz, up to five, strongest first. A swelling level shows up as a pair of sidebands on both sides of the fork that decays with it, so a line with a comparable mirror on the other side, or whose strength or phase changes between the halves, is left alone (and a weaker tone hidden behind a strong pair is examined as the next candidate). Closer than the spectrum of a short reading can separate from the fork (within ±4.5/length Hz; ±0.9 Hz for 5 s), the fork is modelled as a line decaying at its own rate with a slowly changing amplitude and phase, and a steady line and a line decaying with the fork are fitted beside it by least squares to tell the two apart. A steady tone has its complex amplitude and frequency estimated and is subtracted before the fork frequency is estimated again (and the tone again once the fork is better known), and the strike detector subtracts the same tone (left in, its beat with the fork looks like strikes, and as the fork decays it pulls the weights and biases the value). Since the tone's amplitude and frequency come from the same data, the information they take is left out when σ is computed.
5. **A sound that does not decay**: a line is fitted to the logarithm of the level of roughly 1-second pieces. When the decay time is clearly longer than 120 s (the slope minus 4σ is above −1/60 per second), the reading is not taken as a struck fork and is dropped (unless "Measure sustained tones" is on), so a beep that starts suddenly is not mistaken for the fork.
6. **Frequency estimate**: the peak of a periodogram weighted by the decaying amplitude, refined on the exact discrete-time Fourier transform (equivalent to a maximum-likelihood estimate of the weighted phase slope). The error is the Cramér–Rao bound computed from the noise floor. The value is recorded as the frequency at the amplitude-weighted time, with the filter delay removed.
7. **Checks**: if the first and second halves disagree beyond their errors, the temperature is taken to be changing: the error is widened and the rate of change is shown. If the whole-window value disagrees with the mean of the two halves, a phase step is assumed and the error is widened.
8. **Into a temperature**: the relation is written as f(T) = F₀·{1 + (c₀ + c₁x + c₂x²)×10⁻⁶}, x = T − T̄, and fitted to the calibration points by weighted least squares. The thermometer uncertainty is converted into a frequency error with the coefficient. The coefficient has the material's value ±25 %, and the curvature 0 ± 0.3 ppm/K² (steel), as weak prior knowledge. The uncertainty is propagated from the measurement error and the covariance of the fit.

## Verification

The measurement code (`src/dsp.js`) is plain JavaScript with no DOM, so it runs in Node.

```
node test/run.js          # everything (about 5 minutes)
node test/run.js quick    # fewer Monte Carlo runs (about 2 minutes)
node test/recording.js recording.wav   # measure a recording of a real fork (see "Checking with a real fork")
```

With synthesized fork sounds, the tests check the following. z is error ÷ the reported 1σ; with an honest σ its standard deviation is 1.

- **σ calibration**: at SNR 40, 10, −10 and −18 dB, 200 strikes each with their own random numbers (800 in all). The z standard deviation must be within 0.85–1.15 (its standard error at 200 strikes is about 0.05, so this is ±3 of them), the mean within its error, and at most 1.5 % beyond 3σ. Currently 0.92, 0.95, 1.02 and 0.90; 0.948 ± 0.024 overall
- **Swelling level**: depth 0, 10, 30 and 60 %, at 0.3, 1 and 3 Hz. Strike events at most 1.2 times the strikes, readings for at least 90 % of them, and no false "nearby tone". At 60 %, a z standard deviation of 0.8–1.25. Also: soft re-strikes near the noise (SNR −10 dB, every 6 s, decay 4 s) are all found
- **A steady tone next to the fork**: ±0.5, 0.7, 1, 2 and 3 Hz from the fork at −20 and −30 dB relative to the strike. Strike events at most 1.2 times the strikes, readings for at least 90 %, the tone found in 9 of 10 readings at the right offset (±0.05 Hz) and level (±4 dB), and a z standard deviation of 0.75–1.25 after subtraction. In short readings (struck every 6 s, about 4.5 s each), tones at +0.7 and −0.5 Hz are found and subtracted with a z standard deviation of 0.75–1.3. Also: the tone sounding alone for 15 s first gives no reading, and with "Measure sustained tones" on, that tone is measured
- 64 to 4096 Hz, 44.1 / 48 / 96 kHz, noise levels, mains hum, fast decay and bandwidth settings all work
- strikes are segmented without false or missed detections, long rings are split, sustained tones are measured, and segmentation recovers from sudden temperature steps
- temperature change during a strike is detected with the right rate
- phase steps (3–40° without any change in level) are either segmented or reflected in the error
- calibration works with no point, 1, 2 and many points, straight line / auto / quadratic, a fork whose coefficient differs from its material, absorbing the device clock error, and end to end from calibration to measurement
- recordings of real forks in `test/recordings/`, if any (see "Checking with a real fork")

In a browser (headless Chrome), the flow from calibration to measurement with the test signal, audio files, the microphone (virtual device) and saving its recording, CSV and JSON export and import, the language switch, and the absence of overflow and layout shift at iPhone SE width have been checked. Testing on a real iPhone with Safari and with a real fork is still to come (next section).

## Checking with a real fork

This is how to check, with a real fork (for example a Nichion stainless-steel 440 Hz fork), what the simulations show: that σ matches the actual scatter. The recordings are kept in `test/recordings/` as material for later tests.

### What you need

- The fork (on its resonance box if it has one; otherwise clamp its stem in a stand)
- Something to strike it with: a rubber mallet or the like, the same one every time
- The device and microphone you measure with (a phone's built-in microphone is fine)
- A place where the temperature is settled: away from windows, sunlight and air-conditioning drafts. Inside a box or a drawer is steadier still

### Steps

1. Put the fork in place and **leave it untouched for 30 minutes or more** to reach the surrounding temperature. Do not hold it from then on (your hand warms it, and it takes a long time to settle again).
2. Open the page and, under "Fork and calibration", choose 440 Hz and the material. For a Nichion stainless fork, try a magnet: barely attracted means "Stainless, barely magnetic"; attracted means "Stainless, magnetic". No calibration is needed for this check (it compares frequencies).
3. Choose "Mic" in the top bar, turn on "Also keep a recording (WAV)" in the input section, and press "Start". Put the microphone 10–30 cm from the fork and leave it there.
4. **Strike the fork 20 times or more, about every 12 seconds, with the same strength.** Let the previous sound die down somewhat before each strike, touch neither the fork nor the microphone otherwise, and avoid talking and other noises. A "Signal" of 30 dB or more is plenty.
5. Press "Stop" and save the WAV with "Save recording". Save the readings as CSV too.
6. Make **a second recording the same way with the microphone farther away (or striking more softly)**, so that σ is around 10⁻⁴ Hz. When σ is tiny (10⁻⁵ Hz, about 0.1 mK for 304 stainless), small temperature wanderings of the room are larger than σ and make the check harder to read.
7. Analyse it: `node test/recording.js recording.wav` (the settings the page wrote into the WAV, such as the nominal frequency, are used automatically). It prints the frequency and σ of every strike and three ratios of scatter to σ:

| Measure | Computed as | Robust against |
|---|---|---|
| Successive differences | RMS of (f[i+1] − f[i]) ÷ √(σ[i+1]² + σ[i]²) | slow temperature change |
| Second differences | the same for (f[i+1] − 2f[i] + f[i−1]) ÷ √(σ[i+1]² + 4σ[i]² + σ[i−1]²) | a steady rate of change as well |
| Residual of a quadratic trend | √(χ²/(n−3)) after a weighted fit of a quadratic in time | the overall trend |

### Reading the result

- If all are **around 1**, σ is honest. With about 20 strikes, 0.7–1.3 is ordinary chance.
- If only the successive differences are large while the other two are around 1, the temperature is changing slowly (σ is honest).
- If all are above 1.5, something not in σ is at work: strike-to-strike temperature wander (air movement, the impact), a frequency that depends on how hard the fork is struck (amplitude-dependent frequency), movement of the fork or microphone (Doppler effect), or changing noise. Recordings that change only the striking strength, or with the fork in a box, help tell these apart.
- If the far recording (larger σ) gives about 1 and the near one (smaller σ) more than 1, σ is computed correctly and the near recording sees the room's temperature wandering and the like.

### Keeping the recordings as test material

Put the WAV in `test/recordings/` with a `.json` of the same name describing the conditions (see [test/recordings/README.md](test/recordings/README.md)). With `"strikes"` (how many times you struck) given, `node test/run.js` measures the recording every time and checks that the strike events are at most 1.2 times the strikes and the readings at least 90 % of them. The scatter-to-σ ratios are only printed, not judged (only recordings with `"sigma_check": true` are checked for second differences within 0.6–1.6).

## Files and build

| File | Content |
|---|---|
| `index.html` | the single published file (build output) |
| `src/dsp.js` | measurement engine, test signal and temperature model (also runs in Node) |
| `src/app.js` | page logic |
| `src/i18n.js` | English text and the text written by the script (the static Japanese text is in the HTML) |
| `src/style.css`, `src/index.src.html`, `src/icons.html` | styles, page skeleton, icons |
| `build.py` | `python3 build.py` assembles `index.html` from `src/` |
| `test/run.js` | tests |
| `test/recording.js` | measures a recording (WAV) with the same engine and compares the scatter with σ |
| `test/recordings/` | recordings of real forks (test material) and JSON files describing their conditions |

## Limitations

- It measures the temperature of the fork itself; you have to wait for the fork to reach the surrounding temperature.
- Temperature accuracy is set by the calibration. Uncalibrated, it is only a rough guide of about ± 10 K.
- Calibration belongs to a device (and sample rate). On another device, a one-point correction is needed.
- Forks made of materials whose frequency hardly changes with temperature (such as Elinvar) cannot be used.
- A steady sound closer than ±0.4 Hz to the fork cannot be told apart from it and is not subtracted. Sounds that keep changing, such as speech, cannot be subtracted either.
- With a swelling level and a steady nearby tone at the same time, the tone may not be found (especially in short readings). The halves check then finds the disagreement and widens the error, so the value errs on the safe side.
- A sound that keeps ringing without being struck (decay time longer than 120 s) is not recorded unless "Measure sustained tones" is on.
- When the level swells strongly (around 60 %) and slowly, a weak re-strike is occasionally missed (about once in a thousand strikes in simulation; about once in twenty when struck every 6 s). The missed strike is measured together with the previous one as a single reading, and the phase-step check widens its error.
- The microphone needs browser permission. Where it is blocked, such as inside embedded views, open the page on an https site or locally. The test signal and audio files work everywhere.
- Microphone capture may stop when the screen turns off or the browser goes to the background.

## Acknowledgements

The idea of measuring frequency with high resolution from beats comes from [BENESUTA/High-resolution-tuner](https://github.com/BENESUTA/High-resolution-tuner).
