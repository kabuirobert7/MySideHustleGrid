import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';
import tsConfigPaths from 'vite-tsconfig-paths';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import tailwindcss from '@tailwindcss/vite';
import viteReact from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    cloudflare({ viteEnvironment: { name: 'ssr' } }), // Must be first
    tsConfigPaths(), 
    tanstackStart(), 
    viteReact(), 
    tailwindcss()
  ],
});