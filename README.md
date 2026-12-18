<a href="https://manleen959.github.io/pulsetrust/"><img src="docs/pulsetrust.svg" width="100%" alt="PulseTrust v1.3 · Open the live camera pulse monitor. The waveform shows a simulated 72 BPM signal."></a>

<p align="center">
  <a href="https://manleen959.github.io/pulsetrust/"><strong>Open PulseTrust ↗</strong></a> &nbsp; · &nbsp;
  <a href="#try-the-demo">Demo</a> &nbsp; · &nbsp;
  <a href="#use-your-camera">Camera guide</a> &nbsp; · &nbsp;
  <a href="#understand-your-result">Results</a> &nbsp; · &nbsp;
  <a href="#run-locally">Development</a>
</p>

**PulseTrust** estimates pulse rate from small changes in color captured by a phone camera or webcam. In fingertip mode, a brief slip can interrupt the signal without forcing you to restart. The app keeps steady sections and shows an estimate only when they agree.

> [!IMPORTANT]
> PulseTrust is an experimental project without clinical validation. **Signal quality describes the recording.** A score of 90% does not mean the estimate is 90% accurate. Do not use it for diagnosis or treatment.

## Try the demo

Open [PulseTrust](https://manleen959.github.io/pulsetrust/), select **Fingertip** and tap **Try a finger-slip demo**. It runs at 4× speed, needs no camera permission and leaves your history unchanged.

![Simulated scan timeline. The camera settles from 0 to 5 seconds. PulseTrust keeps seconds 5 to 15, skips a slip from 15 to 20, and keeps seconds 20 to 30.](docs/scan-timeline.svg)

At 15 seconds, the simulated finger slips. PulseTrust keeps the first 10-second section. When contact returns, it collects a second one. At 30 seconds, **Simulated reading** shows **72 BPM** from the generated signal.

<details>
<summary><strong>See the mobile demo screens</strong> · Finger slip, recovery and face mode</summary>

<p align="center">
  <img src="docs/demo-slip.png" width="31%" alt="During the simulated slip, PulseTrust retains ten seconds and asks for contact again.">
  <img src="docs/demo-complete.png" width="31%" alt="The recovered fingertip demo displays 72 BPM at 30 seconds.">
  <img src="docs/demo-face.png" width="31%" alt="The simulated face scan finishes at 40 seconds.">
</p>

</details>

## Use your camera

Open the [HTTPS site](https://manleen959.github.io/pulsetrust/) in your browser. Choose a mode, tap **Start measurement** and allow camera access.

| Mode | Setup | Scan time |
| --- | --- | --- |
| **Fingertip** | Rest your hand and gently cover the active rear lens. The flash may turn on. Stop if the phone feels warm. | **25 s** with a steady signal, up to **40 s** after interruptions |
| **Face** | Use the front camera or a webcam. Center your face inside the guide in even light and look ahead. | **40 s** |

> [!TIP]
> **Need to switch apps?** During a fingertip scan, tap **Pause** or switch away. The camera and flash turn off. Return to the same tab and tap **Resume** within **30 seconds**. Completed sections carry over. Reloading the page clears the scan.

## Understand your result

**Good lighting and steady motion can still produce a withheld reading.** These checks describe the camera input. PulseTrust also compares the timing of individual peaks with the strongest repeating frequency in the signal. The two estimates must agree within **5 BPM** in each usable section.

| On screen | What it means |
| --- | --- |
| 🟢 **Signal checks passed** | Enough signal passed the checks to display an estimate in beats per minute (BPM). |
| 🟢 **Estimate after interruption** | Two separate, steady fingertip sections agreed within 5 BPM. The interrupted portion was excluded. |
| 🟠 **Reading withheld** | The app could not confirm a consistent estimate. Check **Signal diagnostics → Details** and the message above the result. |

<details>
<summary><strong>Troubleshoot a scan</strong> · Camera, light, motion and conflicting estimates</summary>

| What happened | What to try |
| --- | --- |
| No camera frames arrived | Open the site directly in a browser tab, allow camera access and close other apps using the camera. |
| The signal was dark or clipped | Check which lens is active. Adjust fingertip contact gently or move away from glare in Face mode. |
| The signal changed abruptly | Support your hand and let contact settle. In fingertip mode, keep scanning while the app looks for another steady section. |
| The estimates disagreed | Try a fresh scan with steady contact. Use **Settings → Demo signal** and **Try demo** to see how movement or dropped frames affect the check. |

</details>

<details>
<summary><strong>How the signal processing works</strong> · From camera frames to BPM</summary>

1. [Camera capture](camera.js) reduces each frame to timestamped color averages and exposure measurements.
2. [Signal processing](signal.js) normally uses green for a fingertip. If green is too dark, it can select red before analysis. Face mode combines all three color channels.
3. [Quality checks](quality.js) compare peak spacing and frequency estimates, then check timing, exposure, motion and regularity.
4. [Fingertip recovery](recovery.js) skips the first five seconds and takes the first two qualifying, non-overlapping 10-second sections. Conflicting sections end the scan without a BPM. Face mode uses overlapping 15-second windows and requires a majority to pass, with the accepted estimates spanning at most 8 BPM.

</details>

## History and privacy

- **On your device** · The browser processes camera frames locally. The app sends no scan data to a server.
- **History** · The browser can keep up to 200 camera session summaries. Turn off **Save session summaries** in Settings or use **Clear history** to remove existing entries.
- **Insights** · Review acceptance rates and reasons for withheld readings. **Add reference** lets you compare a scan with a separate device using the median of three reference values.
- **Data CSV** · With diagnostic export enabled, download numeric samples before refreshing or starting another scan. Keep exports, reference labels and personal recordings out of public commits and issues.

## Run locally

The app uses HTML, CSS and JavaScript modules. No package installation or build step is required. With Git and Python 3 installed, run the following commands.

```bash
git clone https://github.com/Manleen959/pulsetrust.git
cd pulsetrust
python -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://localhost:8000/) on the same computer. For a phone, use the [live HTTPS link](https://manleen959.github.io/pulsetrust/).

### Test a change

From the repository root, use Node.js 22 or later.

```bash
node --test
```

The [interruption test](recovery-sweep.test.mjs) runs **320 simulated cases** across eight pulse rates, four frame rates, five interruption patterns and two color channels. Other tests cover [camera behavior](camera.test.mjs), [peak detection](prominence.test.mjs) and [disagreeing sections](recovery.test.mjs). These tests check software behavior using synthetic inputs.

### Edit and publish

| To change | Start here |
| --- | --- |
| Layout, wording or colors | [views.js](views.js) · [style.css](style.css) |
| Buttons, scan states or history | [app.js](app.js) |
| Capture or pulse estimation | [camera.js](camera.js) · [signal.js](signal.js) · [quality.js](quality.js) |
| Pause, recovery or demo signals | [recovery.js](recovery.js) · [sim.js](sim.js) |
| CSV downloads | [export.js](export.js) |

GitHub Pages publishes the root of `main`. For a small edit, open a file on GitHub, choose the pencil icon and commit the change. For larger changes, test on a branch and merge into `main`. Check [deployment progress](https://github.com/Manleen959/pulsetrust/actions), then refresh the **[same live link](https://manleen959.github.io/pulsetrust/)**.

---

[Open PulseTrust ↗](https://manleen959.github.io/pulsetrust/) &nbsp; · &nbsp; [Report a bug](https://github.com/Manleen959/pulsetrust/issues/new) &nbsp; · &nbsp; [Icon licenses](THIRD_PARTY.txt)
