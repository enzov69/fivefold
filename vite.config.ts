/// <reference types="vitest/config" />
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { relaxCspInDev } from './build/devCsp.ts';
import { serviceWorker } from './build/serviceWorkerPlugin.ts';

export default defineConfig({
  base: './',
  plugins: [preact(), relaxCspInDev(), serviceWorker()],
  build: {
    target: 'safari16',
    sourcemap: false,
    assetsInlineLimit: 0,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
