---
name: ctdutil
description: 当任务涉及登记或设计数据库表结构、生成或校验 Oracle/GaussDB/MySQL/H2 建表 DDL、定义主键与普通/唯一索引、或导出表结构 Excel 时使用。内含 JSON 载荷契约、CLI 用法、错误码与修复流程。
compatibility: 需要 Node.js >= 18 与 ctdutil 仓库（src/core.js）；复制到仓库外时设置 CTDUTIL_ROOT。
---

# ctdutil：表结构登记与 DDL 生成

## 何时使用

- 用户给出表名、字段清单、主键或索引，要求生成建表 SQL。
- 用户要求把一份表结构定义转换成 Oracle / GaussDB / MySQL / H2 方言。
- 用户要求校验表结构 JSON，或修复生成过程中的 `E_*` 错误。
- 用户要求导出表结构总览 Excel（`.xls`）。

**不适用**：数据库反向工程、连接数据库执行 DDL、数据迁移、性能调优、生成 `insert` / `select`。
本工具**不解析已有 DDL**；用户只给了一段 SQL 时，需要先手工转成 JSON 载荷。

## 核心纪律

1. **业务规则只有一份实现**：`src/core.js`。不要自己拼 DDL，也不要在回答里复制一套规则；调用 CLI 或 `Core.generate`。
2. **退出码 0 不等于校验通过**：CLI 默认在校验失败时也返回 0（结果对象本身就是答案）。必须读 `result.ok` 和 `result.errors[].code`，不要解析 `message` 文本。
3. **标识符只能是 ASCII**：schema、表名、字段名、主键名、索引名都必须匹配 `^[A-Za-z_][A-Za-z0-9_]*$`。中文只能出现在 `tableDesc`、`desc` 和注释里。
4. **字段类型是中文枚举**：`字符型` / `数值型` / `整型` / `日期型` / `时间戳`；不要写 `varchar` / `number` / `int`。
5. **索引字段集合不能与主键集合相同**（忽略顺序与大小写），否则 `E_INDEX_EQUALS_PK`。
6. **`unique` 只认布尔 `true`**；字符串 `"true"`、数字 `1` 都会被当成普通索引。
7. **`index.html` 是生成物**：改引擎/界面请改 `src/core.js` / `src/index.template.html`，再跑 `node src/build.mjs`；不要手改 `index.html`。

## 工作流

### 第 1 步：收集最小信息

必须齐备：目标库（`oracle` / `gauss` / `mysql` / `h2`）、`schema`、表名、表描述、至少一个字段（名称、描述、类型；字符型要长度，数值型要精度 + 小数位）。

- 缺 `schema` 或表名时先问用户，不要凭空编造；若用户明确授权你决定，再用业务名推导并在交付时标注。
- 字段描述缺失时，可以根据字段名和业务含义起草，但要向用户说明。
- 不要擅自增加用户没要求的字段、主键或索引。

### 第 2 步：写 JSON 载荷

写到临时文件（UTF-8、无 BOM），例如 `.tmp/ctdutil-payload.json`。最小可用载荷：

```json
{
  "db": "oracle",
  "schema": "scott",
  "table": "log1",
  "tableDesc": "日志表",
  "fields": [
    { "name": "msg", "desc": "消息", "type": "字符型", "length": 2000 }
  ]
}
```

### 第 3 步：生成并校验

在项目根目录执行：

```bash
node src/cli.js --in .tmp/ctdutil-payload.json --pretty
```

或者用 skill 自带 wrapper（会自动定位项目根；下面按项目根给出相对路径，其他 cwd 请用绝对路径。校验失败退出码 2）：

```bash
node skills/ctdutil/scripts/ctdutil-run.mjs --in .tmp/ctdutil-payload.json
```

wrapper 常用参数：`--ddl-out out/emp.sql`、`--excel-out out/emp.xls`、`--ddl`（只打印 DDL）、`--json`（完整结果）、`--schema`；`--help` 查看全部。

> 把 skill 复制到其他项目或全局 skills 目录时，设置 `CTDUTIL_ROOT=<ctdutil 仓库根>`，wrapper 才能定位 `src/core.js`。完整安装步骤见 `INSTALL.md`。

读结果：

- `ok: true` → 进入第 5 步。
- `ok: false` → 看 `errors[]`，按 `code` 修复后重跑。一次会报出全部错误，不需要逐条试。

> CLI 默认会在结果里带上完整的 Excel XML（`excel.content`），输出很大。Agent 优先用 wrapper（默认不生成 Excel），或用 `--out .tmp/result.json` 把结果落文件后只读 `ok` / `errors` / `ddl`。

### 第 4 步：修复循环

高频错误：

| code | 常见原因 | 修复 |
|---|---|---|
| `E_INPUT_SHAPE` | 顶层不是对象，或 `fields` / `indexes` / `pk` 形状不对 | 传 JSON 对象；`fields`、`indexes` 必须是数组，元素必须是对象 |
| `E_DB_REQUIRED` / `E_DB_INVALID` | 没选库，或库名不在四种枚举内 | 设为 `oracle` / `gauss` / `mysql` / `h2` |
| `E_TYPE_INVALID` | 用了 `varchar` / `number` / `字符串` 等 | 改成五种中文类型之一 |
| `E_SCHEMA_INVALID` / `E_TABLE_INVALID` | 标识符含中文、连字符、数字开头 | 改成 ASCII 标识符；中文放描述 |
| `E_FIELD_EMPTY` | `fields` 为空数组 | 至少加一个字段 |
| `E_FIELD_NAME_DUP` | 字段名大小写不敏感重复 | 改名，例如 `user_id` / `user_name` |
| `E_FIELD_DESC_REQUIRED` | 字段描述为空 | 补 `desc` |
| `E_FIELD_LENGTH_REQUIRED` / `E_FIELD_LENGTH_INVALID` | 字符型缺长度或长度非正整数 | 补 `length`，如 `20` |
| `E_FIELD_PRECISION_*` / `E_FIELD_SCALE_*` | 数值型缺精度/小数位，或 `scale >= precision` | 补 `precision`、`scale`，确保 `scale < precision` |
| `E_INDEX_EQUALS_PK` | 索引字段集合与主键完全相同 | 删掉该索引，或换一组字段 |
| `E_INDEX_NAME_DUP` / `E_FIELD_NAME_DUP` | 名称重复（大小写不敏感） | 改名 |
| `E_PK_FIELD_UNKNOWN` | 主键引用了不存在的字段 | 先用 `fields` 定义该字段，或改正字段名 |

完整错误码表见 `references/input-contract.md`。

### 第 5 步：落盘（可选）

```bash
node src/cli.js --in .tmp/ctdutil-payload.json --ddl-out out/emp.sql
```

- 先确保 `out/` 存在；`--ddl-out` **不自动建目录**。
- 只有 `ok: true` 才会写；校验失败默认拒绝（退出码 3，`ddlOut.reason = "draft-refused"`）。
- 不要为了“先落盘”加 `--allow-draft`；草稿不是交付物。
- 文件内容与 `result.ddl` 逐字节一致（UTF-8、无 BOM、不追加换行）。

### 第 6 步：交付

回复至少包含：目标库、`schema.table`、完整 DDL 代码块、落盘路径（如有）、`ok: true` 的校验结论。
不要声称已经执行过 DDL。

## 输入速查

### 顶层字段

| 字段 | 必填 | 规则 |
|---|---|---|
| `db` | 是 | `oracle` / `gauss` / `mysql` / `h2`，大小写不敏感 |
| `schema` | 是 | ASCII 标识符；MySQL 中即 database 名 |
| `table` | 是 | ASCII 标识符；DDL 中统一转小写 |
| `tableDesc` | 是 | 表注释；单引号自动转义为 `''` |
| `fields` | 是 | 至少 1 项 |
| `pk` | 否 | `{ name, fields[] }`；`fields` 为空 = 无主键 |
| `indexes` | 否 | 最多 10 个；每个最多 10 个字段 |

### 字段项

| 字段 | 必填 | 规则 |
|---|---|---|
| `name` | 是 | ASCII 标识符；表内大小写不敏感去重 |
| `desc` | 是 | 列注释，可中文 |
| `type` | 是 | `字符型` / `数值型` / `整型` / `日期型` / `时间戳`；缺省按 `字符型` |
| `length` | 字符型必填 | 正整数，字符串或数字均可 |
| `precision` | 数值型必填 | 正整数 |
| `scale` | 数值型必填 | 非负整数，且必须小于 `precision` |

### 类型映射

| 字段类型 | `oracle` | `gauss` | `mysql` | `h2` |
|---|---|---|---|---|
| 字符型 | `varchar2(n)` | `varchar2(n)` | `varchar(n)` | `varchar(n)` |
| 数值型 | `number(p,s)` | `numeric(p,s)` | `decimal(p,s)` | `numeric(p,s)` |
| 整型 | `integer` | `integer` | `int` | `int` |
| 日期型 | `date` | `date` | `date` | `date` |
| 时间戳 | `timestamp` | `timestamp` | `datetime` | `timestamp` |

### 主键与索引

- `pk.fields` 为空 = 无主键；有字段时 `pk.name` 省略会自动派生 `pk_<小写表名>`。
- `indexes` 最多 10 个，每个最多 10 字段；**顺序即索引列顺序**。
- `indexes[].name` 省略且 `nameAuto` 为 true（默认）时派生 `idx_<小写表名>_01`、`_02`……
- 普通索引 `create index`；`unique: true` → `create unique index`。
- 索引字段集合与主键字段集合完全相同会被拦截（`E_INDEX_EQUALS_PK`）。

### DDL 形态

Oracle / GaussDB / H2（`comment-on` 族）：

```sql
create table scott.emp (...);

comment on table scott.emp is '员工信息表';
comment on column scott.emp.emp_no is '员工编号';

alter table scott.emp add constraint pk_emp primary key (emp_no, emp_name);

create index idx_emp_01 on scott.emp (emp_name, hire_date);

create unique index idx_emp_02 on scott.emp (sal);
```

MySQL（`inline` 族）：列注释写成 `... comment '...'`，表注释写成 `) comment = '...'`。
H2 的主键列在建表时带 `not null`（H2 拒绝在可空列上 `add primary key`）。

所有标识符输出为小写；描述原样输出；单引号转义为 `''`。

## 能力边界

- 只支持 5 种字段类型；不支持 `clob` / `blob` / `json` / `boolean`、自增、默认值、外键、check 约束。
- 只生成 `create table`、注释、主键、普通/唯一索引；不生成 `drop`、`if not exists`、`insert`、`select`。
- 长度/精度只校验正整数与 `scale < precision`，不校验各数据库的物理上限。
- 工具不连接数据库；生成的 DDL 未在真实 MySQL 上执行验证（项目已知边界）。不要声称已验证。
- 数据只在内存 / JSON 文件里，不做持久化。

## 常用命令

项目零依赖（无 `dependencies`），Node.js >= 18；不要执行 `npm install`。

```bash
node src/cli.js --schema                 # 打印输入 JSON Schema
node src/cli.js --in p.json --pretty     # 生成，结果 JSON 写 stdout
node src/cli.js --in p.json --strict     # 校验失败退出码 2
node src/cli.js --in p.json --ddl-out out/t.sql
node src/cli.js --in p.json --no-draft   # 失败时不产草稿
node src/cli.js --help
```

退出码：`0` 已产出结果（校验失败也可能 0）；`1` 输入/用法错误；`2` `--strict` 且校验失败；`3` 结果已产出但 `--ddl-out` 未落盘。

## 参考

- `references/input-contract.md`：完整输入/输出/错误码/退出码契约。
- `references/examples.md`：四种库的完整载荷、期望 DDL、场景配方。
- `INSTALL.md`：安装到其他 Agent、设置 `CTDUTIL_ROOT` 的说明（面向人类）。
- `docs/AI接口契约.md`：ctdutil 仓库内的权威契约（与本 skill 同步；冲突时以它和 `src/core.js` 为准）。
- `tests/fixtures/ok-*.json`：可直接复用的合法载荷。

> 除 `references/` 与 `INSTALL.md` 外，上述路径均相对 ctdutil 仓库根目录。

## 维护本项目

```bash
node tests/run.js          # 全量测试（6 文件 / 520 断言）
node src/build.mjs         # 重新生成 index.html
node src/build.mjs --check # 生成物漂移检查
```

改业务规则 → `src/core.js`；改界面 → `src/index.template.html`；然后重建、跑测试。`index.html` 不要手改。
改契约时同步更新本 skill 的 `references/input-contract.md` 与 `references/examples.md`（或至少确认它们仍准确）。
