# Theater Fullday — Panduan Publikasi Google Play Console

Theater Fullday adalah aplikasi obrolan PWA real-time berbasis React, Vite, dan Firebase (Auth, Cloud Firestore, Firebase Storage) yang sudah dilengkapi aset dan fitur kepatuhan untuk pengajuan ke **Google Play Console** (melalui Trusted Web Activity / PWABuilder).

## 1. Tautan Kepatuhan Publik

Setelah aplikasi di-deploy ke domain produksi (HTTPS), gunakan URL berikut pada Google Play Console dan Google Cloud OAuth Consent Screen:

| Kebutuhan Google Console | Path Publik |
| :--- | :--- |
| **Privacy Policy URL** (App content & OAuth) | `https://<domain-anda>/privacy.html` |
| **Terms of Service URL** (OAuth & Komunitas) | `https://<domain-anda>/terms.html` |
| **Delete Account URL** (Data Safety — Play Console) | `https://<domain-anda>/delete-account.html` |
| **Digital Asset Links** (Verifikasi Android TWA) | `https://<domain-anda>/.well-known/assetlinks.json` |
| **Web App Manifest** (PWABuilder / Bubblewrap) | `https://<domain-anda>/manifest.webmanifest` |

## 2. Pemetaan `google-play-assets.json` ke Google Play Console

Buka `google-play-assets.json` sebagai acuan pengisian formulir di **Google Play Console > Policy and programmes > App content**:

1. **Privacy Policy (`publicUrls.privacyPolicyPath`)**:
   - Masukkan `https://<domain-anda>/privacy.html`.
   - Kebijakan Privasi dan Syarat Layanan juga tersedia di dalam aplikasi melalui `LegalModal` pada layar login dan tab **Profil & PIN**.

2. **Data Safety (`dataSafety`)**:
   - **Does your app collect or share any of the required user data types?** → `Yes` (`collectsOrSharesUserData: true`).
   - **Is all of the user data collected by your app encrypted in transit?** → `Yes` (`dataEncryptedInTransit: true`, HTTPS/TLS via Firebase).
   - **Do you provide a way for users to request that their data is deleted?** → `Yes` (`providesInAppAccountDeletion: true`) dan masukkan `https://<domain-anda>/delete-account.html` pada kolom **Delete account URL**.
   - Centang tipe data sesuai `dataSafety.dataTypes`:
     - **Personal info**: `Name`, `Email address`, `User IDs` (*Collected*, *Not shared*, *Required* — App functionality & Account management).
     - **Messages**: `Other in-app messages` (*Collected*, *Not shared*, *Optional* — App functionality & Security/Compliance).
     - **Photos and videos**: `Photos` (*Collected*, *Not shared*, *Optional* — App functionality).
     - **Files and docs**: `Files and docs` (*Collected*, *Not shared*, *Optional* — App functionality).

3. **User-Generated Content / Moderasi (`appContentDeclarations.userGeneratedContent`)**:
   - Pengguna dapat melaporkan pesan (`Laporkan` pada gelembung pesan masuk → tersimpan ke koleksi `reports`) dan memblokir pengguna (`Pengguna Diblokir` di **Profil & PIN**).

4. **Store Listing (`app`)**:
   - Gunakan `app.name`, `app.shortDescription`, `app.fullDescription`, dan `app.developerContactEmail` untuk halaman **Main store listing**.

## 3. Pengemasan Aplikasi Android Native (`/android` — Capacitor / Android Studio)

Proyek ini sudah dikonfigurasi sebagai aplikasi Android native melalui **Capacitor** di folder `android/` dengan ID paket `com.theaterfullday.app`:

1. **Sinkronisasi kode web ke proyek Android**:
   ```bash
   npm run android:sync
   ```
   Perintah ini menjalankan `npm run build` dan menyalin hasil build ke `android/app/src/main/assets/public/`.
2. **Buka di Android Studio atau build via Gradle**:
   - Buka di Android Studio: `npm run android:open` (lalu pilih **Build > Generate Signed App Bundle / APK**).
   - Atau lewat terminal di dalam folder `android/`:
     - Debug APK: `./gradlew assembleDebug`
     - Release App Bundle (`.aab` untuk Google Play Store): `./gradlew bundleRelease`

## 4. Alternatif Pengemasan Android App Bundle (`.aab`) dengan PWABuilder / Bubblewrap

1. Buka [PWABuilder](https://www.pwabuilder.com/) atau jalankan `@bubblewrap/cli` dengan URL aplikasi produksi Anda (`/manifest.webmanifest`).
2. Unduh paket Android (`.aab`) beserta kunci penandatanganan (atau ambil **App signing key certificate SHA-256** dari **Google Play Console > Setup > App signing**).
3. Perbarui `package_name` dan `sha256_cert_fingerprints` di `public/.well-known/assetlinks.json` agar sesuai dengan aplikasi Android Anda, lalu deploy ulang web agar bar alamat browser hilang otomatis di Android TWA.
4. Unggah `.aab` ke **Internal testing / Closed testing / Production** di Google Play Console.
