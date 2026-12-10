import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages 项目站点部署在 /coslink/ 子路径下。
// 本地开发用它没影响（dev server 会自动处理）。
export default defineConfig({
  base: '/coslink/',
  plugins: [react()],
})
