import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.ionic.starter',
  appName: 'topper',
  webDir: 'www',
  server: {
    url: 'https://topper-5bbaa.web.app',
    cleartext: true
  }
};

export default config;
