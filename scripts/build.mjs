// 构建入口脚本
// 作用：
// 1. 用跨平台的方式把 TMP/TEMP 指到项目根下的 .tmp，绕开 Windows 默认临时目录的权限锁
//    （echarts 引入后模块数涨到 651，Windows esbuild 删默认 TEMP 目录文件偶发 Access is denied）
// 2. 顺序跑 tsc -b && vite build，任一步失败退出码非零
// 3. Vercel / 本地 Linux 也能跑（fileURLToPath 取绝对路径，不用 URL.pathname）

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const localTmp = join(projectRoot, '.tmp');

// 确保目录存在
try {
  mkdirSync(localTmp, { recursive: true });
} catch (e) {
  // 目录已存在 or 权限不够：不致命，后面 spawn 时 env 会继续用
}

// 跨平台设置临时目录
// Windows / *nix 都认 TMP 和 TEMP，两边都设最稳妥
process.env.TMP = localTmp;
process.env.TEMP = localTmp;

// 同时也把 Vite 的缓存指过来
process.env.VITE_CACHE_DIR = join(localTmp, 'vite-cache');

const nodeBin = process.execPath;
// .bin/tsc 和 .bin/vite 是 npm 的平台 shim（Windows 上有 .cmd，*nix 上是 .sh），
// 直接 node 执行会把 sh 脚本当成 JS 去 parse 炸掉。
// 正确做法：跨平台都用真实 bin 路径，node 直接跑。
const tscBin = join(
  projectRoot,
  'node_modules',
  'typescript',
  'bin',
  'tsc',
);
const viteBin = join(
  projectRoot,
  'node_modules',
  'vite',
  'bin',
  'vite.js',
);

function run(label, cmd, args) {
  console.log(`\n> ${label}`);
  const r = spawnSync(cmd, args, {
    cwd: projectRoot,
    env: process.env,
    stdio: 'inherit',
  });
  if (r.error) {
    console.error(`${label} 执行异常：`, r.error.message);
    process.exit(1);
  }
  if (r.status !== 0) {
    console.error(`${label} 失败（退出码 ${r.status}）`);
    process.exit(r.status);
  }
}

// 先 tsc，再 vite
run('tsc -b', nodeBin, [tscBin, '-b']);
run('vite build', nodeBin, [viteBin, 'build']);

console.log('\n✓ build 完成');
