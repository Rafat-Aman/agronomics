# Digital Agronomics

Digital Agronomics is a farming assistant for Bangladeshi farmers, in English and Bangla. It gives crop advice based on a field's soil and the local weather. It can also spot plant diseases from a photo, map fields, and plan irrigation. It runs as a web app and as an Android app.

**Live site:** https://agronomics-red.vercel.app  
**Android app:** [download the latest APK](https://github.com/Rafat-Aman/agronomics/releases/latest/download/agronomics.apk)

## Features

- **Crop recommendation:** ranks crops for a field using its soil type, soil fertility, location and current weather. Each suggestion shows how well the crop suits the field, its season, expected yield, estimated profit and market demand. Past recommendations are saved.
- **Disease detection:** take a photo of a plant to get a diagnosis and treatment advice.
- **Crop roadmap:** a stage-by-stage growing plan for a chosen crop.
- **Field mapper:** mark fields on a map and store their details.
- **Irrigation advisor and weather forecast:** watering advice that takes the local forecast into account.
- **Knowledge center and voice assistant:** farming guides, and questions answered by voice or text.
- **Bilingual:** the app works in English and Bangla.

## My part

This was a team project. I built the AI layer: I integrated the language model into the crop recommendation system, so soil, field and weather data turn into ranked crop suggestions.

## Tech stack

TypeScript, React 19, Vite, Tailwind CSS, Firebase (Auth, Firestore, Storage), Google Gemini API (gemini-2.5-flash, free tier), Capacitor (Android).

## How the AI calls work

The browser never sees the AI API key. Screens call `src/lib/ai.ts`, which sends the request to a serverless function, `api/ai.ts`. That function checks the user's Firebase sign-in token, caps the response length, and calls Google's Gemini API with the server-side `GEMINI_API_KEY`. The model can be changed with the `GEMINI_MODEL` variable (default `gemini-2.5-flash`) without touching the app.

## Deploying to Vercel

1. Import the repository in Vercel. It detects Vite automatically.
2. Add these environment variables: `GEMINI_API_KEY` (from Google AI Studio), all the `VITE_FIREBASE_*` values, and `VITE_WEATHER_API_KEY`.
3. Deploy, then add the Vercel domain under Firebase → Authentication → Settings → Authorized domains.

## Running locally

1. Install the dependencies:
   ```
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Gemini, Firebase and weather API keys.
3. Start the app together with the API function, then open the URL it prints:
   ```
   npx vercel dev
   ```
   `npm run dev` also works, but only for the screens that don't use AI.
4. To build the Android app yourself, set `VITE_API_BASE_URL` to your deployed site, then run:
   ```
   npm run cap:sync
   ```
   Then open the `android/` folder in Android Studio.

## Android releases

GitHub Actions builds the APK (`.github/workflows/android-apk.yml`) and attaches it to a GitHub release. Run the workflow from the Actions tab, or push a tag such as `v1.0.1`. It needs one repository secret, `ANDROID_ENV`, holding the app's `.env` values (Firebase config, weather key, `ANDROID_FIREBASE_API_KEY`).
