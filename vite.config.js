import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative asset paths: the same build works on Vercel (served at /) and GitHub Pages (/nfl-draft-war-room/)
export default defineConfig({
  plugins: [react()],
  base: './',
});
