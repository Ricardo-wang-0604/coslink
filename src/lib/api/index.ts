// src/lib/api/index.ts
// 本期直接导出 mock 实现；第 9 轮再接 supabase 分支
// 组件只从这里 import，永远不知道后面是哪套

export { api, resetMock } from './mock';
export type { Api, ApiResult } from './types';
export * from './types';
