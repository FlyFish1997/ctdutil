# ctdutil 输入 / 输出契约（Agent 速查）

> 版本：2.2.0（与 `src/core.js` 的 `Core.VERSION` 同步）
> 权威来源：`docs/AI接口契约.md` + `src/core.js`。本文件是给 Agent 的压缩版；冲突时以项目内文档和引擎为准。
> 机器可读契约：`node src/cli.js --schema`（JSON Schema 2020-12）。

## 1. 输入

### 1.1 形状

顶层必须是一个 JSON 对象。`fields`、`indexes` 必须是数组，数组元素必须是对象；`pk` 必须是对象。
`fields` 或 `indexes` 缺失时按空数组处理（随后会得到 `E_FIELD_EMPTY` 等业务错误），不是 `E_INPUT_SHAPE`。

### 1.2 顶层字段

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `db` | `"oracle"` \| `"gauss"` \| `"mysql"` \| `"h2"` | 是 | 目标库；大小写不敏感，首尾空格自动去除 |
| `schema` | string | 是 | ASCII 标识符 `^[A-Za-z_][A-Za-z0-9_]*$`；MySQL 中即 database 名 |
| `table` | string | 是 | 同上；DDL 中统一转小写 |
| `tableDesc` | string | 是 | 表描述；生成表注释，单引号转义为 `''` |
| `fields` | array | 是 | 至少 1 项 |
| `pk` | object | 否 | `{ name, fields[] }`；`fields` 为空 = 无主键 |
| `indexes` | array | 否 | 最多 10 个；空数组合法 |

### 1.3 `fields[]`

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `name` | string | 是 | ASCII 标识符；同一表内大小写不敏感去重 |
| `desc` | string | 是 | 字段描述；生成列注释，可中文 |
| `type` | `"字符型"` \| `"数值型"` \| `"整型"` \| `"日期型"` \| `"时间戳"` | 是 | 缺省按 `字符型` |
| `length` | string \| number | 字符型必填 | 正整数 |
| `precision` | string \| number | 数值型必填 | 正整数 |
| `scale` | string \| number | 数值型必填 | 非负整数，且必须小于 `precision`；`0` 合法 |

### 1.4 `pk`

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `name` | string | 有主键字段时建议给 | 省略或留空时自动派生 `pk_` + 小写表名 |
| `fields` | string[] | 否 | 必须是已定义字段名；不得重复；空数组 = 无主键 |

主键名不是“随便起”的：界面和引擎都按 `pk_<小写表名>` 联动。手工给别的名字也合法，但通常没必要。

### 1.5 `indexes[]`

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `name` | string | 可派生 | ASCII 标识符；索引之间不得重名（大小写不敏感） |
| `nameAuto` | boolean | 否 | 默认 `true`：未给 `name` 时派生 `idx_` + 小写表名 + `_序号`（从 `01` 起） |
| `unique` | boolean | 否 | 默认 `false`。**只有布尔 `true` 才算唯一索引**；`"true"` / `1` 按普通索引处理 |
| `fields` | string[] | 是 | 至少 1 个、最多 10 个；**顺序即索引列顺序**；集合不得与主键字段集合完全相同 |

### 1.6 宽容化与规范化

- 计数类字段（`length` / `precision` / `scale`）既接受字符串也接受数字。
- `db` 大小写不敏感；所有字符串首尾空格自动去除。
- `type` 缺省时按 `字符型` 处理。
- 输出 `data` 中 `length` / `precision` / `scale` 一律是字符串。
- 数字字段不会做“整数性”的隐式修正：`"10.5"` 仍会在校验阶段报 `E_FIELD_LENGTH_INVALID` 等。

### 1.7 类型映射

| 字段类型 | `oracle` | `gauss` | `mysql` | `h2` |
|---|---|---|---|---|
| 字符型 | `varchar2(n)` | `varchar2(n)` | `varchar(n)` | `varchar(n)` |
| 数值型 | `number(p,s)` | `numeric(p,s)` | `decimal(p,s)` | `numeric(p,s)` |
| 整型 | `integer` | `integer` | `int` | `int` |
| 日期型 | `date` | `date` | `date` | `date` |
| 时间戳 | `timestamp` | `timestamp` | `datetime` | `timestamp` |

为什么有差异：

- MySQL 没有 `varchar2`，所以用 `varchar`。
- H2 常规/文件模式用标准 `varchar`（`varchar2` 只是兼容别名，官方不建议）。
- MySQL 的时间戳用 `datetime`，避免 `timestamp` 的 1970–2038 范围和自动更新语义。

## 2. 输出

结果对象固定为同一形状（成功与失败同形，便于程序无分支取值）：

```json
{
  "ok": true,
  "version": "2.2.0",
  "errors": [],
  "warnings": [],
  "data": {
    "db": "oracle",
    "schema": "scott",
    "table": "emp",
    "tableDesc": "员工信息表",
    "fields": [],
    "pk": { "name": "pk_emp", "fields": [] },
    "indexes": []
  },
  "ddl": "create table scott.emp (\n ...",
  "excel": {
    "fileName": "表结构设计_scott_emp.xls",
    "mimeType": "application/vnd.ms-excel;charset=utf-8",
    "content": "\ufeff<?xml ...",
    "bom": true
  },
  "generatedAt": "2026-09-15T17:26:07.185Z",
  "input": { "source": "D:\\...\\mytable.json" },
  "ddlOut": { "path": "D:\\...\\out\\emp.sql", "written": true, "draft": false, "reason": null }
}
```

| 字段 | 说明 |
|---|---|
| `ok` | 是否通过全部校验 |
| `version` | 引擎版本 |
| `errors` | 错误数组，一次全报、按步骤排序；每项 `{ code, message }`，部分带 `step` / `field` / `index` |
| `warnings` | 校验失败时含 `W_DRAFT`，提醒 `data` / `ddl` 只是草稿 |
| `data` | 规范化后的数据；失败时仍返回，仅供定位 |
| `ddl` | 生成的 DDL；`--no-draft` 且校验失败时为 `null` |
| `excel` | 仅 `includeExcel: true` 时返回；CLI 默认 `true`，`Core.generate` 默认 `false` |
| `generatedAt` | 成功时为 ISO 时间；失败时为 `null` |
| `input.source` | CLI 追加：输入来源绝对路径或 `<stdin>` |
| `ddlOut` | 仅 CLI 给出 `--ddl-out` 时追加：`{ path, written, draft, reason }` |

`ddlOut.reason` 取值：`null`（成功）/ `"draft-refused"` / `"ddl-null"` / `"write-failed"`。

**程序侧判定纪律**：以 `ok` / `errors[].code` 判定，**不要解析 `message` 文本**（文案可能微调，code 稳定）。

## 3. 错误码

### 3.1 形状 / 规范化类

这些错误在 `normalizeInput` 阶段产生；一旦出现，`generate` **不会**继续跑业务校验（避免刷屏）。

| code | 触发条件 | 修复 |
|---|---|---|
| `E_INPUT_SHAPE` | 顶层不是对象；`fields` / `indexes` 不是数组；数组元素不是对象；`pk` 不是对象 | 传 JSON 对象，数组元素必须是对象 |
| `E_DB_INVALID` | `db` 不是 `oracle` / `gauss` / `mysql` / `h2` | 改成四种枚举之一 |
| `E_TYPE_INVALID` | `type` 不在五种中文类型内 | 改成 `字符型` / `数值型` / `整型` / `日期型` / `时间戳` |

### 3.2 业务校验类

| code | 触发条件 | 修复 |
|---|---|---|
| `E_DB_REQUIRED` | 未选择数据库 | 设置 `db` |
| `E_SCHEMA_REQUIRED` | `schema` 为空 | 补 schema |
| `E_SCHEMA_INVALID` | `schema` 不是合法标识符 | 改成 ASCII 标识符 |
| `E_TABLE_REQUIRED` | 表名为空 | 补表名 |
| `E_TABLE_INVALID` | 表名不是合法标识符 | 改成 ASCII 标识符 |
| `E_TABLE_DESC_REQUIRED` | 表描述为空 | 补 `tableDesc` |
| `E_FIELD_EMPTY` | 一个字段都没有 | 至少加一个字段 |
| `E_FIELD_NAME_REQUIRED` | 字段名为空 | 补 `name` |
| `E_FIELD_NAME_INVALID` | 字段名不是合法标识符 | 改成 ASCII 标识符 |
| `E_FIELD_NAME_DUP` | 字段名重复（大小写不敏感） | 改名 |
| `E_FIELD_DESC_REQUIRED` | 字段描述为空 | 补 `desc` |
| `E_FIELD_LENGTH_REQUIRED` | 字符型未填长度 | 补 `length` |
| `E_FIELD_LENGTH_INVALID` | 长度不是正整数 | 改成 `>= 1` 的整数 |
| `E_FIELD_PRECISION_REQUIRED` | 数值型未填精度 | 补 `precision` |
| `E_FIELD_PRECISION_INVALID` | 精度不是正整数 | 改成 `>= 1` 的整数 |
| `E_FIELD_SCALE_REQUIRED` | 数值型未填小数位数 | 补 `scale`（`0` 合法） |
| `E_FIELD_SCALE_INVALID` | 小数位数不是非负整数 | 改成 `>= 0` 的整数 |
| `E_FIELD_SCALE_GE_PRECISION` | 小数位数 ≥ 精度 | 让 `scale < precision` |
| `E_PK_NAME_REQUIRED` | 有主键字段但主键名为空 | 通常不会遇到：`generate` / CLI 会自动派生 `pk_<表名>`；仅在直接调用 `validate` 喂未规范化数据时出现 |
| `E_PK_NAME_INVALID` | 主键名不是合法标识符 | 改成 ASCII 标识符，或留空让引擎派生 |
| `E_PK_FIELD_UNKNOWN` | 主键引用了不存在的字段 | 先定义该字段，或改正主键字段名 |
| `E_PK_FIELD_DUP` | 主键字段重复 | 去重 |
| `E_INDEX_COUNT_EXCEED` | 索引数超过 10 | 删到 10 个以内 |
| `E_INDEX_FIELDS_REQUIRED` | 索引未选择字段 | 补字段，或删掉该索引 |
| `E_INDEX_FIELDS_EXCEED` | 单个索引字段数超过 10 | 减少到 10 个以内 |
| `E_INDEX_NAME_REQUIRED` | 索引名为空（且 `nameAuto` 为 false） | 补 `name`，或把 `nameAuto` 设为 true |
| `E_INDEX_NAME_INVALID` | 索引名不是合法标识符 | 改成 ASCII 标识符 |
| `E_INDEX_NAME_DUP` | 索引名与其他索引重复（大小写不敏感） | 改名 |
| `E_INDEX_EQUALS_PK` | 索引字段集合与主键字段集合完全相同（与顺序无关） | 删掉该索引，或换一组字段 |

> 注意：`E_PK_NAME_REQUIRED` 在 `docs/AI接口契约.md` 中列出，用于直接调用 `Core.validate` 的场景；通过 `generate` / CLI 时主键名会自动派生，所以实际不会触发。这是引擎“命名联动”的一部分。

## 4. 退出码与落盘

| 退出码 | 含义 |
|---|---|
| `0` | 已产出结果对象。**校验失败也是 0**（结果对象本身就是答案） |
| `1` | 无法产出结果对象：输入文件读不到、stdin 为空、JSON 解析失败、用法错误、`--out` 写不进去 |
| `2` | 仅 `--strict` 且业务校验未通过（优先于 3） |
| `3` | 结果对象已产出，但 `--ddl-out` 未落盘：草稿被拒 / `--no-draft` / 写盘失败 |

### `--ddl-out` 纪律

- 文件内容与 `result.ddl` **逐字节一致**（UTF-8、无 BOM、不追加额外换行）。
- 校验未通过时**默认拒绝写盘**，避免磁盘上留下语法不完整的 `.sql`；确需写出必须显式加 `--allow-draft`。
- 草稿被拒时不创建空文件；`--ddl-out` 不自动建目录，目录不存在会以退出码 3 报 `write-failed`。
- 不指定 `--ddl-out` 时结果对象完全不变（不新增 `ddlOut` 字段）。

### CLI 选项

| 选项 | 说明 |
|---|---|
| `--in <file>` | 输入 JSON 文件；省略时从 stdin 读取 |
| `--out <file>` | 结果 JSON 写入文件（默认写 stdout） |
| `--ddl-out <file>` | 把 `result.ddl` 写入本地文件 |
| `--allow-draft` | 校验未通过时也允许写草稿 DDL（默认拒绝） |
| `--pretty` | 结果 JSON 缩进 2 空格 |
| `--schema` | 输出输入 JSON Schema 后退出 |
| `--strict` | 业务校验未通过时退出码 2（默认 0） |
| `--no-draft` | 校验未通过时不生成 DDL 草稿（`ddl` 为 `null`） |
| `--help` | 显示帮助 |

## 5. 浏览器内入口

`index.html` 内联同一份引擎，暴露两个对象：

```js
window.Core.version                 // "2.2.0"
window.ctdutil.getData()            // 当前界面数据（深拷贝）
window.ctdutil.setData(payload)     // 灌入数据并回到第一步
window.ctdutil.generate(payload)    // 同 Core.generate
window.ctdutil.goToStep(5)          // 跳步（不触发校验）
window.ctdutil.validateAll()        // 当前数据的全部错误
```

`window.Core` 等同于 `require('src/core.js')`，含 `generate` / `validate` / `normalizeInput` / `buildDdl` / `buildExcel` / `jsonSchema`。

## 6. 生成规则细节

- 所有 SQL 标识符（schema、表、字段、主键、索引）输出为**小写**。
- 描述原样输出；SQL 字符串中的单引号转义为 `''`。
- Oracle / GaussDB / H2 使用 `comment on table/column ... is '...'`。
- MySQL 使用列内联 `comment '...'`，表注释写成 `) comment = '...'`（MySQL 没有 `comment on`）。
- H2 的主键列在建表时写 `not null`；其他库不额外加。
- 索引语法四库一致：`create index ...` / `create unique index ...`。
- 字段顺序 = `fields` 数组顺序；索引列顺序 = `indexes[].fields` 数组顺序。
- Excel 导出为 Excel 2003 SpreadsheetML（`.xls`），UTF-8 BOM，Sheet 名取表名（清洗非法字符并截断到 31 字符），含基本信息、字段定义（含目标库数据类型）、主键、索引，不含 DDL。
