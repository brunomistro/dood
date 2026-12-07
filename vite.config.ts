import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so the build works on GitHub Pages under /<repo>/.
  base: './',
  plugins: [tailwindcss()],
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
