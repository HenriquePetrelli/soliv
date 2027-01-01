import { CapacitorConfig } from '@capacitor/cli';

// By default the native app ships and loads its own build (`dist/`), which is
// what works offline and what the stores accept. Loading a remote page is
// only for live-reload while developing — opt in explicitly:
//   CAP_SERVER_URL=https://<preview-url> npx cap sync
const devServerUrl = process.env.CAP_SERVER_URL;

const config: CapacitorConfig = {
  appId: 'br.com.veliv.app',
  appName: 'veliv',
  webDir: 'dist',
  // Fundo enquanto a página não aparece: claro, também com o celular no escuro.
  backgroundColor: '#F9FAFB',
  ...(devServerUrl
    ? {
        server: {
          url: devServerUrl,
          cleartext: devServerUrl.startsWith('http://'),
        },
      }
    : {}),
};

export default config;
