import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    watch: {
      // Windows의 Docker Desktop에서 바인드 마운트된 파일 변경을 chokidar(기본 감시자)가
      // 못 잡는 경우가 있어 HMR이 아예 안 일어남 - 폴링으로 주기적으로 mtime을 확인하게 함
      usePolling: true,
      interval: 300,
    },
  },
})
