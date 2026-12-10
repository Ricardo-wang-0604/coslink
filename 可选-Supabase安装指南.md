# 第 0 轮 · 安装指南

> 做完这七步，才能在 TRAE 里开工。预计 30 分钟。

---

## 已经替你装好的

| 东西 | 状态 | 说明 |
|---|---|---|
| Node.js | ✅ **v24.19.0** | 已有，`C:\Program Files\nodejs\` |
| npm / npx / pnpm | ✅ | 已有 |
| **Git** | ✅ **2.56.1** | 刚才用 winget 装的，路径 `C:\Program Files\Git\cmd\` |
| 网络到 Supabase / Vercel / GitHub | ✅ | 都通，实测 1.4–2.2 秒 |

**新开一个 PowerShell 窗口**，敲 `git --version` 能看到版本号就说明生效了。

---

## 还需要你做的（4 步）

### ① 注册 Supabase（约 10 分钟）

1. 打开 https://supabase.com
2. 右上角 **Start your project**
3. 用邮箱注册 —— 或者直接用 GitHub 账号登录（更快，跳过邮箱验证）
4. 注册后可能要验证邮箱，去邮箱点一下链接

> 如果卡在注册/验证，别硬耗。告诉我，我改成腾讯云 CloudBase 的规格。

### ② 新建项目（约 3 分钟，然后等 2 分钟初始化）

| 字段 | 填什么 |
|---|---|
| Organization | 默认的就行 |
| Project name | `coslink` |
| Database Password | **随便设一个强密码，记在记事本里** |
| Region | **Southeast Asia (Singapore)** —— 离国内最近 |
| Pricing Plan | Free |

点 **Create new project**，等它转完（进度条走完，大约 2 分钟）。

### ③ 拿两个密钥

左侧栏 **Project Settings**（齿轮）→ **API**：

- **Project URL** —— 长得像 `https://abcdefgh.supabase.co`
- **anon / public** —— 一长串 `eyJhbGciOi...`

把这两个复制下来。

### ④ 填进 `.env.local`

项目根目录已经有 `.env.local`，打开，把两行等号后面的内容换掉：

```
VITE_SUPABASE_URL=https://你的项目.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

> `anon` 是**公开**密钥，本来就给浏览器用的，写进前端不算泄露。
> 真正的安全靠数据库的 RLS 策略（`db/schema.sql` 里已经写好）。

### ⑤ 建表（最关键的一步）

1. 左侧栏 **SQL Editor** → **New query**
2. 打开 `db/schema.sql`，**全选复制**
3. 粘进编辑器 → 右下角 **Run**（或 Ctrl+Enter）

**预期**：显示 `Success. No rows returned`。

**报错了怎么办**：把红字第一行的错误原文发我，我看是哪一行。
最常见的是 `type already exists` —— 说明跑过一遍了，不影响。

### ⑥ 验证建表成功

再开一个 New query，粘这段跑：

```sql
select table_name
from information_schema.tables
where table_schema = 'public'
order by table_name;
```

**应该看到 17 张表**（profiles、teams、team_roles、applications、messages……）。
少了就说明 `schema.sql` 中途报错了。

---

## 装完之后

回到 TRAE，对话框里 `Ctrl+V`（第 1 轮提示词已经在剪贴板上），回车。

---

## 可能会遇到的坑

| 现象 | 原因 | 怎么办 |
|---|---|---|
| `git --version` 报"无法识别" | 老窗口没刷新 PATH | 关掉重开一个新窗口 |
| Supabase 注册页打不开 | 网络抖动 | 挂代理试；或换 GitHub 登录 |
| 建表报 `permission denied` | 用错了角色 | SQL Editor 默认就是 postgres 角色，正常不会；报错发我 |
| `npm install` 卡住 | npm 源慢 | 我可以帮你换淘宝镜像，说一声 |
| 一周后项目连不上 | Supabase 免费版闲置会暂停 | 控制台点 **Restore project** |
| `.env.local` 改了没生效 | Vite 要重启 | 停掉 `npm run dev` 重开 |

---

## 关于 `.gitignore`

TRAE 生成项目后，确认 `.gitignore` 里有这两行（没有就加上）：

```
.env
.env.local
.env*.local
```

密钥不进 git 仓库 —— 这是习惯问题，不是安全问题（anon key 本来就是公开的，但数据库密码不能进）。
