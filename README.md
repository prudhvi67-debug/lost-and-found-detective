# THE LOST & FOUND DETECTIVE

AI-powered Lost and Found platform for educational institutions, campuses, and public spaces, built with **React + TypeScript**, **Firebase (Auth, Cloud Firestore, Hosting — Spark Free Tier compatible)**, and **Gemini AI (`@google/genai`)**.

## Architecture Highlights (Free Spark-Tier Compatible)

- **Firebase Authentication & Cloud Firestore:** Full user registration, login, forgot/reset password flow, role-based access (`student` / `admin`), and real-time Firestore subscriptions on Firebase's free Spark tier.
- **Firebase Storage Temporarily Disabled:** Because Firebase Storage requires a Blaze billing upgrade, `VITE_ENABLE_IMAGE_STORAGE` defaults to `false`. The photograph upload field remains visible and clearly marked temporarily unavailable while `imageUrl: null` and `imagePath: null` preserve the exact schema for future Storage activation—with zero fake image URLs.
- **Gemini-Powered Text Matching:** Text reports (`itemName`, `category`, `brand`, `color`, `location`, `timestamp`, `description`, and confidential verification notes) are analyzed and matched server-side using `@google/genai` (`gemini-4-hydrogen`).
  - **Spark Free-Tier Worker (`functions/src/worker.ts`):** Runs locally in Node with `GEMINI_API_KEY` + Firebase Admin SDK against live Firestore—no Blaze billing or client API key exposure required.
  - **Blaze Cloud Functions (`functions/src/index.ts`):** Ready for `onDocumentCreated` and `onCall` deployment with Google Secret Manager (`defineSecret("GEMINI_API_KEY")`) if upgraded later (`VITE_ENABLE_FUNCTIONS=true`).
- **Privacy-First Firestore Split:** Public item attributes live in `ITEMS`, while private identifying details and verification answers remain protected in `ITEM_SECRETS`, `MATCH_SECRETS`, and `VERIFICATION_SUBMISSIONS` via `firestore.rules`.

## Local Setup

1. Install dependencies:
   ```powershell
   npm --prefix functions install
   npm --prefix frontend install
   ```
2. Copy environment templates:
   - `frontend/.env.example` → `frontend/.env.local` (fill in your Firebase Web App config; keep `VITE_ENABLE_IMAGE_STORAGE=false` and `VITE_ENABLE_FUNCTIONS=false` for free Spark tier).
   - Copy `.firebaserc.example` → `.firebaserc` and set your Firebase project ID.
3. Optional — Run the free local Gemini text-matching worker against live Firestore:
   ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS="path\to\serviceAccountKey.json"
   $env:GEMINI_API_KEY="your-gemini-api-key"
   npm --prefix functions run worker
   ```
4. Grant Administrator Role (server-side custom claim + `USERS/{uid}` role):
   ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS="path\to\serviceAccountKey.json"
   node scripts/set-admin-role.mjs <USER_UID>
   ```

## Verification Commands

```powershell
npm run typecheck
npm run lint
npm test
npm run build
npm run audit:secrets
```

## Deployment (Free Spark Tier — Auth, Firestore & Hosting)

1. Enable **Firebase Authentication (Email/Password)** and **Cloud Firestore** in the Firebase Console, and verify your `.web.app` domain under **Authentication → Settings → Authorized domains**.
2. Rebuild and verify the production bundle + secret scan:
   ```powershell
   npm run typecheck
   npm run lint
   npm test
   npm run build
   npm run audit:secrets
   ```
3. Authenticate and deploy Firestore rules/indexes + Hosting (no Storage or Cloud Functions billing required):
   ```powershell
   npx firebase-tools login
   npx firebase-tools deploy --only firestore,hosting
   ```

*(Future Upgrade)* When Firebase Blaze billing is enabled later, set `VITE_ENABLE_IMAGE_STORAGE=true` and `VITE_ENABLE_FUNCTIONS=true` in `frontend/.env.local`, configure `npx firebase-tools functions:secrets:set GEMINI_API_KEY`, rebuild, and deploy `firestore,storage,functions,hosting`.
