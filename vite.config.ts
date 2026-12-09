import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// 배포 번호: 앱이 version.json 과 비교해서 다르면 스스로 최신으로 바꾼다 (src/version.ts)
const BUILD_ID = Date.now().toString(36)

// 주소 경로: GitHub Pages 는 https://<user>.github.io/dotori-village/ , Vercel 은 도메인 바로 아래 (/)
// (Vercel 에서 빌드하면 VERCEL 환경 변수가 붙는다)
const BASE = process.env.VERCEL ? '/' : '/dotori-village/'

// https://vite.dev/config/
export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  base: BASE,
  // 학교의 오래된 아이패드·크롬북에서도 열리도록 문법을 낮춘다 (three.js의 static 블록 등은 Safari 16.4 미만에서 통째로 오류)
  build: { target: ['es2020', 'safari14', 'chrome87', 'firefox78'] },
  plugins: [
    react(),
    {
      name: 'version-file',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID }) })
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      // 새 배포가 있으면 백그라운드로 받아서 자동 적용 (main.tsx에서 새로고침)
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,glb,gltf}'],
        // 게임이 커져서 메인 파일이 기본 한도(2MiB)를 넘었다. 한도를 올려야 오프라인 저장(미리 받아 두기)에서 빠지지 않는다.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        // index.html은 항상 네트워크 먼저 (버전 밀림 방지)
        navigateFallback: null,
      },
      manifest: {
        name: '신령섬 수호대',
        short_name: '신령섬 수호대',
        description: '우리 신화 속 섬을 가꾸고 지키는 학급운영 게임',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        background_color: '#cfeef3',
        theme_color: '#2b3f78',
        lang: 'ko',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: {
    host: true, // 같은 와이파이의 태블릿·크롬북에서 접속 가능하게 (0.0.0.0 바인딩)
  },
})
