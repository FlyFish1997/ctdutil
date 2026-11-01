# ctdutil Agent Skill 安装指南

本文说明如何把 `skills/ctdutil/` 安装到其他 Agent / 项目，以及安装后必须处理的依赖和常见问题。

## 先理解：它不是完全自包含的 skill

`skills/ctdutil/` 是 ctdutil 的**薄封装**：

```text
skills/ctdutil/
├── SKILL.md                 # 工作流、纪律、输入速查
├── INSTALL.md               # 本文件
├── references/
│   ├── input-contract.md    # 完整输入/输出/错误码契约
│   └── examples.md          # 四种数据库载荷与期望 DDL
└── scripts/
    └── ctdutil-run.mjs      # 调用 ctdutil 引擎的 wrapper
```

真正生成 DDL / Excel、做业务校验的是 ctdutil 仓库里的 `src/core.js`。wrapper 只负责：

1. 找到 ctdutil 项目根；
2. 读取 JSON 载荷；
3. 调用 `Core.generate`；
4. 按需写出 DDL / Excel；
5. 输出摘要或完整 JSON。

因此：

- **只复制 `SKILL.md`**：不可用，缺少 `references/` 和 wrapper。
- **复制整个 skill，但没有 ctdutil 仓库**：wrapper 会报“找不到 ctdutil 项目根”。
- **复制整个 skill，并设置 `CTDUTIL_ROOT` 指向 ctdutil 仓库**：可用。
- **把 skill 放在 ctdutil 仓库内部**：wrapper 会自动向上找到仓库根，通常不需要设置环境变量。

## 最短路径

1. 复制整个 `skills/ctdutil/` 到目标宿主的 skills 目录。
2. skill 不在 ctdutil 仓库内时，设置 `CTDUTIL_ROOT` 指向 ctdutil 仓库。
3. 运行 `node <skill>/scripts/ctdutil-run.mjs --schema`，确认能加载引擎。
4. 在 Agent 中用 `@ctdutil`（OpenCode）或 `/ctdutil`（Claude Code）调用。

## 安装前检查

| 检查项 | 要求 |
|---|---|
| Node.js | `>= 18`，执行 `node --version` 确认 |
| ctdutil 仓库 | 存在 `package.json`（`name` 为 `ctdutil`）和 `src/core.js` |
| 目标宿主 | 支持 `SKILL.md` / Agent Skills；不支持时只能手动转写为规则 |
| 文件权限 | Agent 能读取 ctdutil 仓库、执行 `node`、写入临时文件和输出目录 |
| 网络 | 不需要；wrapper 不访问网络 |
| 数据库 | 不需要；本工具只生成 DDL，不连接数据库 |
| npm | 不需要；项目零依赖，不要执行 `npm install` |

> **不要只复制 `SKILL.md`。** 安装单位是整个 `skills/ctdutil/` 目录。

## 选择安装方式

| 场景 | 推荐做法 | 需要 `CTDUTIL_ROOT` 吗 |
|---|---|---|
| 就在 ctdutil 仓库里使用 | 保持 `skills/ctdutil/` 原位，并在宿主配置中指向它（OpenCode 可用 `"skills": ["./skills"]`） | 通常不需要 |
| 复制到同机器的其他项目 | 复制整个目录到目标项目的 skills 目录 | 需要，指向本机 ctdutil 仓库 |
| 复制到全局 skills 目录 | 复制到宿主的用户级 skills 目录 | 需要，指向本机 ctdutil 仓库 |
| 复制到另一台机器 | 连同 ctdutil 仓库一起复制，或至少复制 `package.json` + `src/core.js` | 需要，指向目标机器上的仓库 |
| 只复制 skill 目录，不带 ctdutil 引擎 | 不完整，wrapper 无法工作 | 无法解决，必须补引擎 |

> 跨机器只复制 `package.json` + `src/core.js` 时，要保持目录结构：`<root>/package.json`（`name` 为 `ctdutil`）+ `<root>/src/core.js`。

## 通用安装步骤

### 1. 复制整个目录

以本仓库为源：

```powershell
$src = 'D:\DISK\CODE\dsh\ctdutil\skills\ctdutil'
$skillsDir = 'C:\path\to\target\.opencode\skills'

New-Item -ItemType Directory -Force $skillsDir | Out-Null
Copy-Item -Recurse -Force $src $skillsDir
```

复制后应得到：

```text
C:\path\to\target\.opencode\skills\ctdutil\SKILL.md
C:\path\to\target\.opencode\skills\ctdutil\references\...
C:\path\to\target\.opencode\skills\ctdutil\scripts\ctdutil-run.mjs
```

### 2. 放到宿主认的目录

不同宿主的目录不同，见下面的“各宿主安装”。

### 3. 让 wrapper 找到 ctdutil 引擎

如果 skill 不在 ctdutil 仓库内部，设置 `CTDUTIL_ROOT`：

```powershell
$env:CTDUTIL_ROOT = 'D:\DISK\CODE\dsh\ctdutil'
```

永久设置（Windows 用户级，设置后重启 Agent）：

```powershell
[Environment]::SetEnvironmentVariable(
  'CTDUTIL_ROOT',
  'D:\DISK\CODE\dsh\ctdutil',
  'User'
)
```

macOS / Linux：

```bash
export CTDUTIL_ROOT=/path/to/ctdutil
```

可以把这一行加入 `~/.bashrc` 或 `~/.zshrc`。

### 4. 验证

先验证 wrapper 能加载引擎（不需要输入文件）：

```powershell
node 'C:\path\to\target\.opencode\skills\ctdutil\scripts\ctdutil-run.mjs' --schema
```

能看到 JSON Schema 输出，说明 `src/core.js` 已被找到并加载。

再用一个最小载荷验证生成：

```powershell
$payload = Join-Path $env:TEMP 'ctdutil-payload.json'
@'
{
  "db": "oracle",
  "schema": "scott",
  "table": "log1",
  "tableDesc": "日志表",
  "fields": [
    { "name": "msg", "desc": "消息", "type": "字符型", "length": 2000 }
  ]
}
'@ | Set-Content -Encoding utf8 $payload

node 'C:\path\to\target\.opencode\skills\ctdutil\scripts\ctdutil-run.mjs' --in "$payload"
```

期望看到类似输出：

```text
OK  ctdutil 2.2.0 | oracle | scott.log1 | fields=1 pk=none indexes=0 | ddl=...
```

如果 ctdutil 仓库就在手边，也可以直接用仓库里的 fixture：

```powershell
node 'C:\path\to\target\.opencode\skills\ctdutil\scripts\ctdutil-run.mjs' `
  --in 'D:\DISK\CODE\dsh\ctdutil\tests\fixtures\ok-oracle.json'
```

### 5. 在 Agent 里调用

- **OpenCode**：直接说“用 ctdutil 生成表结构 DDL”，或输入 `@ctdutil`。
- **Claude Code**：输入 `/ctdutil`，或直接用自然语言描述任务。
- 其他宿主：按它的 skill 调用方式；有些宿主只支持自动推荐，有些需要显式 `/name`。

如果 Agent 仍然执行 `node src/cli.js ...`，说明它把 cwd 当成了 ctdutil 仓库根。复制到其他项目后，应让它改用 wrapper 的绝对路径，并设置 `CTDUTIL_ROOT`。

## 各宿主安装

### OpenCode

OpenCode V2 会自动搜索：

| 范围 | 目录 |
|---|---|
| 项目 | `.opencode/skills/ctdutil/SKILL.md` |
| 全局 | `~/.config/opencode/skills/ctdutil/SKILL.md` |
| 项目兼容 | `.claude/skills/ctdutil/SKILL.md`、`.agents/skills/ctdutil/SKILL.md` |
| 全局兼容 | `~/.claude/skills/ctdutil/SKILL.md`、`~/.agents/skills/ctdutil/SKILL.md` |

也可以在 `opencode.json` / `opencode.jsonc` 中追加搜索目录：

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "skills": ["./skills"]
}
```

注意：

- `skills` 里的**相对路径从 OpenCode 当前工作目录解析**，不是从配置文件所在目录解析。通常在项目根启动 OpenCode 时，`./skills` 才指向项目根下的 `skills/`。
- OpenCode 的 skill ID 由路径决定：`.../ctdutil/SKILL.md` 的 ID 是 `ctdutil`；frontmatter 的 `name` 只是显示名。
- `description` 缺失时，skill 不会出现在模型的自动推荐列表里。
- 如果 skill 没出现，检查 `permissions` 中的 `skill` 规则、`metadata.opencode/autoinvoke: false`，以及是否有同名 ID 被后面的来源覆盖。

OpenCode 项目级复制示例：

```powershell
$src = 'D:\DISK\CODE\dsh\ctdutil\skills\ctdutil'
$skillsDir = 'C:\path\to\target-project\.opencode\skills'

New-Item -ItemType Directory -Force $skillsDir | Out-Null
Copy-Item -Recurse -Force $src $skillsDir
```

### Claude Code

Claude Code 使用 Agent Skills 标准，读取：

| 范围 | 目录 |
|---|---|
| 项目 | `.claude/skills/ctdutil/SKILL.md` |
| 个人（所有项目） | `~/.claude/skills/ctdutil/SKILL.md` |

本 skill 的 frontmatter 已设为 `name: ctdutil`，因此在 Claude Code 中的命令名是 `/ctdutil`。

> OpenCode 也会把 `.claude/skills` 作为兼容来源；同时使用 OpenCode 和 Claude Code 时，一份复制通常够用。

复制示例：

```powershell
$src = 'D:\DISK\CODE\dsh\ctdutil\skills\ctdutil'
$skillsDir = Join-Path $HOME '.claude\skills'

New-Item -ItemType Directory -Force $skillsDir | Out-Null
Copy-Item -Recurse -Force $src $skillsDir
```

新增顶层 `.claude/skills/` 目录后，Claude Code 可能需要重启会话或执行 `/reload-skills` 才能发现。

> 如果目标宿主严格按 Agent Skills 规范校验，`SKILL.md` 的 `name` 必须与目录名一致（小写字母、数字、连字符）。本仓库已按此规则设置；不要随意改成中文或带空格的名字。

### 其他支持 Agent Skills 的宿主

按宿主文档把整个 `skills/ctdutil/` 放到它的 skills 目录。安装后重点检查：

1. `SKILL.md` 是否在正确层级（通常 `skills/ctdutil/SKILL.md`）。
2. frontmatter 的 `name` 是否与目录名一致。
3. `description` 是否非空。
4. `references/`、`scripts/` 是否一起复制。
5. 宿主是否允许执行 `node`，以及是否能读到 `CTDUTIL_ROOT` 指向的目录。

### 不支持 SKILL.md 的宿主

例如只支持 Cursor rules、`AGENTS.md`、自定义 system prompt 的宿主：它们不会自动发现这个 skill。可选做法：

- 把 `SKILL.md` 的核心纪律和工作流转写成该宿主的规则文件；
- 让 Agent 直接阅读 `skills/ctdutil/SKILL.md` 和 `references/`；
- 仍然用 `scripts/ctdutil-run.mjs` 执行生成，而不是让 Agent 自己拼 DDL。

这只是“把内容接进去”，不是真正的 skill 自动发现。

## `CTDUTIL_ROOT` 说明

wrapper 按以下顺序查找 ctdutil 项目根：

1. 环境变量 `CTDUTIL_ROOT`；
2. 当前工作目录（cwd）向上；
3. skill 的 `scripts/` 目录向上。

每一步都会检查目录中是否有：

- `package.json`，且 `name === "ctdutil"`；
- `src/core.js`。

因此：

- `CTDUTIL_ROOT` 应指向 ctdutil **仓库根**（或仓库内部任意子目录，wrapper 会继续向上找）。
- 指向仓库的父目录不会向下搜索，找不到引擎。
- 路径含空格时，在 PowerShell 中要加引号。
- 如果 Agent 运行在 WSL / Docker / 远程环境，`CTDUTIL_ROOT` 必须是**该环境内可见的路径**。例如 WSL 中可能是 `/mnt/d/DISK/CODE/dsh/ctdutil`，而不是 `D:\...`。
- 如果 Agent 的沙箱只允许访问目标项目，必须把 ctdutil 仓库复制进沙箱，或把仓库路径加入允许列表。

不设置 `CTDUTIL_ROOT` 时，把 skill 放在 ctdutil 仓库内部也能工作，因为 wrapper 会从脚本位置向上找到仓库根。

## 常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| OpenCode 里看不到 skill | 目录不对、缺少 `description`、`autoinvoke` 关闭、权限拒绝、ID 被覆盖 | 检查 `.opencode/skills/ctdutil/SKILL.md`、frontmatter、`permissions`、是否有同名 skill |
| Claude Code 里没有 `/ctdutil` | 目录不对、`SKILL.md` 不在 skill 根、frontmatter 解析失败、未重载 | 检查 `.claude/skills/ctdutil/SKILL.md`，确认首行是 `---`，重启或 `/reload-skills` |
| `找不到 ctdutil 项目根` | 未设置 `CTDUTIL_ROOT`，或路径不对，或缺少 `package.json` / `src/core.js` | 设置 `CTDUTIL_ROOT` 到仓库根；确认 `package.json` 的 `name` 是 `ctdutil` |
| `Cannot find module ...src/core.js` | 同上，wrapper 找到了错误的根或文件被移动 | 修正 `CTDUTIL_ROOT`，不要只复制 skill |
| `node` 不是内部或外部命令 | 未安装 Node 或 PATH 不对 | 安装 Node.js >= 18，重开终端 |
| Agent 执行 `node src/cli.js` 失败 | cwd 不是 ctdutil 仓库根 | 改用 wrapper 绝对路径 + `CTDUTIL_ROOT`，或把 cwd 切到仓库根 |
| 校验返回 `E_*` | 载荷业务错误，不是安装问题 | 按 `references/input-contract.md` 的错误码修复 |
| 中文乱码 | 终端编码或文件编码不对 | 用 UTF-8；PowerShell 管道输入用 `Get-Content -Raw -Encoding utf8`；wrapper 容忍 UTF-8 BOM |
| `--ddl-out` 没写出文件 | 输出目录不存在，或校验失败 | 先创建输出目录；校验失败默认拒绝写草稿，确需写草稿才加 `--allow-draft` |
| 环境变量设置了但 Agent 读不到 | Agent 在另一个 shell / 服务中启动，未继承变量 | 设置用户级环境变量并重启 Agent，或从已设置变量的终端启动 |

## 卸载

1. 删除宿主 skills 目录下的 `ctdutil/` 整个目录。
2. 如果用了 OpenCode 的 `skills` 配置，删除对应路径。
3. 如果不再使用，可删除用户级 `CTDUTIL_ROOT` 环境变量。
4. 本 skill 不写注册表、不装 npm 包、不建数据库，删除目录即可清理主体。

## 安全与边界

- wrapper 执行的是本地 `src/core.js`，只读输入 JSON、写 DDL/Excel；不访问网络、不连接数据库。
- 安装前应确认来源可信，并检查 `scripts/ctdutil-run.mjs` 是否有非预期改动。
- `--allow-draft` 会在校验失败时写出草稿 DDL，草稿不是交付物；生产流程不要默认开启。
- 生成 DDL 不等于在数据库执行 DDL；本工具不会执行任何 SQL。
- Agent 的 shell / 文件权限应按最小权限配置；只需要读 ctdutil 仓库、读输入、写输出目录。

## 安装检查清单

- [ ] Node.js `>= 18`
- [ ] 复制了完整的 `skills/ctdutil/`（含 `references/`、`scripts/`）
- [ ] 目标宿主支持 `SKILL.md`，且放到了正确的 skills 目录
- [ ] `SKILL.md` 的 `name` 与目录名一致（本仓库为 `ctdutil`）
- [ ] skill 不在 ctdutil 仓库内时，已设置 `CTDUTIL_ROOT`
- [ ] `node <skill>/scripts/ctdutil-run.mjs --schema` 能正常输出
- [ ] 用一个最小载荷验证返回 `OK`
- [ ] 宿主能列出 / 调用 `ctdutil` skill
- [ ] Agent 有执行 `node` 和读取 ctdutil 仓库的权限
- [ ] 输出目录已创建
- [ ] 没有执行 `npm install`（本项目零依赖）
