/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg:     '#F7F5F2',   // 纸
        card:   '#FFFFFF',
        border:  '#E3DFD8',   // 发丝线
        text: {
          primary:   '#17151F', // 墨
          secondary: '#5D5A66',
          muted:     '#98939F',
        },
        accent:  '#7566E8',   // 紫 · 只给动作
        coral:   '#FF806E',   // 珊瑚 · 只给数据/热度
        mint:    '#A5D9D0',   // 薄荷 · 只给已确认/完成
        success: '#2F9E6E',
        warning: '#C8811A',
        danger:  '#D64545',
      },
      borderRadius: {
        sm:     '4px',      // 小标签、输入框
        card:   '10px',     // 卡片（原 14px 收紧）
        input:  '8px',
        poster: '14px',     // 只有海报用大圆角
        pill:   '999px',
      },
      boxShadow: {
        card: '0 1px 3px rgba(0,0,0,.06)',
      },
      fontFamily: {
        sans: ['Inter', 'PingFang SC', 'Microsoft YaHei', '-apple-system', 'Segoe UI', 'Roboto', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        body: ['15px', '1.6'],
      },
    },
  },
  plugins: [],
}
