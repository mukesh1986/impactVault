import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.vault.impactVault',
  appName: 'impactVault',
  webDir: 'dist',
  server: {
    allowNavigation: ['impact-vault-app-copy-09df371b.base44.app', '*.base44.app']
  }
};

export default config;
