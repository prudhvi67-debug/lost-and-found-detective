import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
    plugins: [react()],
    build: {
        sourcemap: false,
        rollupOptions: {
            output: {
                manualChunks: {
                    "react-vendor": ["react", "react-dom", "react-router-dom"],
                    "firebase-core": ["firebase/app", "firebase/auth", "firebase/app-check"],
                    "firebase-firestore": ["firebase/firestore"],
                    "firebase-services": ["firebase/storage", "firebase/functions"]
                }
            }
        }
    }
});
