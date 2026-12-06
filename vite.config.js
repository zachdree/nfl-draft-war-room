import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves this repo at /nfl-draft-war-room/
export default defineConfig({
  plugins: [react()],
  base: '/nfl-draft-war-room/',
});
