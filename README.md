# Service Tracker

- `ServiceTracker.apk`: the Android app. This copy contains your first three shifts, so don't share it.
- `index.html`: the tracker page. The web version and the Android app both use it.
- `android/`: the rest of the Android app.
  - `src/`: Java code for storage, the nightly reminder and backups
  - `web/phone.js`: saves shifts on the phone and adds the reminder and backup section
  - `res/`, `fonts/`: icon, colors and lettering
  - `starter-shifts.json`: the shifts built into the APK
  - `signing/`: the key that proves an update comes from you. Keep it private and don't lose it. Without it, a new version can't install over the old one.

## Build a new APK

Needs bash (Linux or WSL), Java 11 or later, Python 3, `zip`, and an Android SDK for Linux with `platforms;android-35` and `build-tools;35.0.0`.

    export ANDROID_HOME=/path/to/android-sdk
    VERSION=2 bash android/build.sh ServiceTracker.apk

Raise `VERSION` each time. Without a starter file, as above, the APK has no shifts in it and is safe to share. Shifts already on a phone stay there when you update.
