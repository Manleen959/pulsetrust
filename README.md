# PulseTrust

PulseTrust is a browser-based camera pulse monitor with fingertip and face modes. Use **Try a finger-slip demo** to see how an interrupted scan recovers without turning on the camera.

This is experimental software. The signal score measures consistency. It does not establish clinical accuracy. Do not use PulseTrust for diagnosis or treatment.

## Update the live site

GitHub Pages serves the root of the **main** branch. Open a file on GitHub, choose the pencil icon, edit and commit to main. Once the Pages deployment succeeds, reload the same site link. There is no bundle to regenerate. For larger changes, use a branch and merge it into main after testing.

| Change | Files |
| --- | --- |
| Wording and layout | [views.js](views.js), [style.css](style.css) |
| Scan controls and history | [app.js](app.js) |
| Camera capture and flash | [camera.js](camera.js) |
| Pulse estimation and quality checks | [signal.js](signal.js), [quality.js](quality.js) |
| Interrupted fingertip scans | [recovery.js](recovery.js) |
| Simulated signals | [sim.js](sim.js) |

## Run and test

Serve this folder with a local web server, for example **python -m http.server 8000 --bind 127.0.0.1**. Open **http://localhost:8000/**. Use the HTTPS Pages link on a phone. ES modules require a server.

Run **node --test** with Node.js 22 or later. The tests use generated signals, including interruptions and conflicting estimates. They test software behavior, not medical accuracy.

## Privacy

This static edition processes camera frames on the device. It has no telemetry endpoint. Session history is browser-local and can be disabled in Settings or cleared in History. Changing the hosting domain starts a separate history. Keep exported CSVs, labels, and recordings out of this public repository.

Icon licenses are in [THIRD_PARTY.txt](THIRD_PARTY.txt).
