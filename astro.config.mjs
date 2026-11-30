// @ts-check
import { defineConfig, envField } from 'astro/config';

import node from '@astrojs/node';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone', bodySizeLimit: 25 * 1024 * 1024 }),
  integrations: [react()],
  server: { host: '127.0.0.1', port: 4321 },
  security: {
    allowedDomains: [
      { protocol: 'http', hostname: '127.0.0.1' },
      { protocol: 'http', hostname: 'localhost' },
      { protocol: 'https', hostname: 'minvitation.site' },
      { protocol: 'https', hostname: 'www.minvitation.site' },
    ],
  },
  env: {
    validateSecrets: true,
    schema: {
      HOST: envField.string({ context: 'server', access: 'secret', default: '127.0.0.1' }),
      PORT: envField.number({ context: 'server', access: 'secret', default: 4321, int: true, min: 1, max: 65535 }),
      SITE_URL: envField.string({ context: 'server', access: 'secret', url: true }),
      DATABASE_PATH: envField.string({ context: 'server', access: 'secret', min: 1 }),
      GALLERY_SOURCE: envField.enum({ context: 'server', access: 'secret', values: ['database', 'cos'], default: 'database' }),
      COS_SECRET_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
      COS_SECRET_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      COS_BUCKET: envField.string({ context: 'server', access: 'secret', optional: true }),
      COS_REGION: envField.string({ context: 'server', access: 'secret', optional: true }),
      COS_PUBLIC_BASE_URL: envField.string({ context: 'server', access: 'secret', default: 'https://image.minvitation.site', url: true }),
      UPLOAD_STORAGE: envField.enum({ context: 'server', access: 'secret', values: ['auto', 'local', 'cos'], default: 'auto' }),
      UPLOAD_DIR: envField.string({ context: 'server', access: 'secret', optional: true }),
      NODE_ENV: envField.enum({ context: 'server', access: 'secret', values: ['development', 'production', 'test'], default: 'development' }),
      PUBLIC_AMAP_KEY: envField.string({ context: 'client', access: 'public', default: '' }),
      PUBLIC_AMAP_SECURITY_CODE: envField.string({ context: 'client', access: 'public', default: '' }),
    },
  },
  vite: {
    plugins: [tailwindcss()],
    ssr: { external: ['better-sqlite3', 'cos-nodejs-sdk-v5'] },
  }
});
