import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative base: works on GitHub Pages (/tarkov-savior-guide/) and on Vercel previews (/). Routes use the URL hash.
  base: './',
  plugins: [react()],
});
