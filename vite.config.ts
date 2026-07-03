import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/twee-workbench/',
  resolve: {
    tsconfigPaths: true,
  },
});
