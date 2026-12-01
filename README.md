# teater (`com.teater.fullday`)

Native Android application built with **Kotlin**, **Jetpack Compose**, **Material Design 3**, **Firebase Auth (Google Sign-In via Credential Manager)**, **Cloud Firestore**, and **WebRTC**.

## Configuration
- **App Name**: `teater`
- **Application ID**: `com.teater.fullday`
- **Version**: `1.0.1` (`versionCode = 1`)
- **SDK Targets**: `minSdk = 24` (Android 7.0) · `targetSdk = 34` (Android 14) · `compileSdk = 36`
- **Orientation**: Portrait (`android:screenOrientation="portrait"`)
- **APK Output**: `./teater.apk`

## Features
- **Google Sign-In**: Credential Manager (`GetSignInWithGoogleOption` / `GetGoogleIdOption`) linked to Firebase Authentication.
- **Panggung Utama & Direct Chat**: Real-time messaging, read receipts, typing indicators, stage attendees list, stage emojis, compressed image sharing, chunked file attachments (up to 5 MB), and AAC voice notes.
- **PIN Friend Discovery**: 8-character PIN friend requests, atomic batch friend acceptance, user blocking, and message reporting.
- **Voice Calls**: 1-to-1 WebRTC voice calling (`stream-webrtc-android`) with Firestore signaling.
- **Status & Video Clips**: Public status feed supporting YouTube, YouTube Shorts, TikTok, and Instagram Reels/Posts with inline playback.
- **Stage Sound Cues & Compliance**: Synthesized notification sounds (`AudioTrack`) with DataStore preferences, legal/privacy tabs, and permanent account & data deletion.

## Build & Verify
```bash
gradle :app:assembleRelease
```
