# ctdutil 载荷与场景配方

> 下面所有载荷都可以直接保存为 UTF-8 JSON 文件，用
> `node src/cli.js --in <file> --pretty` 或
> `node skills/ctdutil/scripts/ctdutil-run.mjs --in <file>` 运行。
> 四个完整示例与 `tests/fixtures/ok-*.json` 一致，DDL 与 `tests/golden/*.sql` 逐字符一致。

## 1. 从自然语言到载荷

### 字段类型怎么选

| 用户描述 | `type` | 还要填 |
|---|---|---|
| 编号、名称、编码、手机号、身份证号、文本、备注 | `字符型` | `length`（正整数） |
| 金额、价格、费率、比例、带小数的数量 | `数值型` | `precision`、`scale`，且 `scale < precision` |
| 年龄、个数、次数、状态码、布尔标记 | `整型` | 无 |
| 日期、生日、入职日期 | `日期型` | 无 |
| 时间、创建时间、更新时间 | `时间戳` | 无 |

> 手机号、订单号、身份证号优先用 `字符型`，避免前导零丢失或数值溢出。

### 示例：一句话需求

> 在 Oracle 的 `scott` 下建员工表 `emp`：工号 `emp_no`（20 位）、姓名 `emp_name`（50 位）、薪资 `sal`（10 位、2 位小数）、年龄 `age`、入职日期 `hire_date`、创建时间 `created_at`；主键为工号 + 姓名；`emp_name + hire_date` 建普通索引；`sal` 建唯一索引。

对应载荷见下面的「Oracle 完整示例」。

## 2. Oracle 完整示例

载荷：

```json
{
  "db": "oracle",
  "schema": "scott",
  "table": "emp",
  "tableDesc": "员工信息表",
  "fields": [
    { "name": "emp_no", "desc": "员工编号", "type": "字符型", "length": "20", "precision": "", "scale": "" },
    { "name": "emp_name", "desc": "员工姓名'含单引号", "type": "字符型", "length": "50", "precision": "", "scale": "" },
    { "name": "sal", "desc": "薪资", "type": "数值型", "length": "", "precision": "10", "scale": "2" },
    { "name": "age", "desc": "年龄", "type": "整型", "length": "", "precision": "", "scale": "" },
    { "name": "hire_date", "desc": "入职日期", "type": "日期型", "length": "", "precision": "", "scale": "" },
    { "name": "created_at", "desc": "创建时间", "type": "时间戳", "length": "", "precision": "", "scale": "" }
  ],
  "pk": { "name": "pk_emp", "fields": ["emp_no", "emp_name"] },
  "indexes": [
    { "name": "idx_emp_01", "fields": ["emp_name", "hire_date"] },
    { "name": "idx_emp_02", "unique": true, "fields": ["sal"] }
  ]
}
```

生成 DDL：

```sql
create table scott.emp (
    emp_no varchar2(20),
    emp_name varchar2(50),
    sal number(10,2),
    age integer,
    hire_date date,
    created_at timestamp
);

comment on table scott.emp is '员工信息表';
comment on column scott.emp.emp_no is '员工编号';
comment on column scott.emp.emp_name is '员工姓名''含单引号';
comment on column scott.emp.sal is '薪资';
comment on column scott.emp.age is '年龄';
comment on column scott.emp.hire_date is '入职日期';
comment on column scott.emp.created_at is '创建时间';

alter table scott.emp add constraint pk_emp primary key (emp_no, emp_name);

create index idx_emp_01 on scott.emp (emp_name, hire_date);

create unique index idx_emp_02 on scott.emp (sal);
```

## 3. MySQL 完整示例

要点：列注释内联，表注释在 `) comment = '...'`；表名 `T_ORDER` 在 DDL 中转小写。

```json
{
  "db": "mysql",
  "schema": "shop",
  "table": "T_ORDER",
  "tableDesc": "订单主表'含单引号",
  "fields": [
    { "name": "order_id", "desc": "订单号", "type": "字符型", "length": "32", "precision": "", "scale": "" },
    { "name": "buyer_name", "desc": "买家姓名", "type": "字符型", "length": "50", "precision": "", "scale": "" },
    { "name": "amount", "desc": "金额", "type": "数值型", "length": "", "precision": "18", "scale": "4" },
    { "name": "qty", "desc": "数量", "type": "整型", "length": "", "precision": "", "scale": "" },
    { "name": "order_date", "desc": "下单日期", "type": "日期型", "length": "", "precision": "", "scale": "" },
    { "name": "created_at", "desc": "创建时间", "type": "时间戳", "length": "", "precision": "", "scale": "" }
  ],
  "pk": { "name": "pk_t_order", "fields": ["order_id"] },
  "indexes": [
    { "nameAuto": true, "fields": ["buyer_name"] },
    { "name": "idx_t_order_date", "nameAuto": false, "unique": true, "fields": ["order_date", "qty"] }
  ]
}
```

生成 DDL：

```sql
create table shop.t_order (
    order_id varchar(32) comment '订单号',
    buyer_name varchar(50) comment '买家姓名',
    amount decimal(18,4) comment '金额',
    qty int comment '数量',
    order_date date comment '下单日期',
    created_at datetime comment '创建时间'
) comment = '订单主表''含单引号';

alter table shop.t_order add constraint pk_t_order primary key (order_id);

create index idx_t_order_01 on shop.t_order (buyer_name);

create unique index idx_t_order_date on shop.t_order (order_date, qty);
```

## 4. GaussDB 完整示例（索引名自动派生）

`pk.name` 省略 → 自动派生 `pk_t_order`；两个索引都省略 `name` → `idx_t_order_01` / `idx_t_order_02`。

```json
{
  "db": "gauss",
  "schema": "public",
  "table": "T_ORDER",
  "tableDesc": "订单主表",
  "fields": [
    { "name": "order_id", "desc": "订单号", "type": "字符型", "length": "32", "precision": "", "scale": "" },
    { "name": "amount", "desc": "金额", "type": "数值型", "length": "", "precision": "18", "scale": "4" },
    { "name": "qty", "desc": "数量", "type": "整型", "length": "", "precision": "", "scale": "" },
    { "name": "order_date", "desc": "下单日期", "type": "日期型", "length": "", "precision": "", "scale": "" }
  ],
  "pk": { "fields": ["order_id"] },
  "indexes": [
    { "nameAuto": true, "fields": ["order_date"] },
    { "nameAuto": true, "fields": ["order_id", "order_date"] }
  ]
}
```

生成 DDL：

```sql
create table public.t_order (
    order_id varchar2(32),
    amount numeric(18,4),
    qty integer,
    order_date date
);

comment on table public.t_order is '订单主表';
comment on column public.t_order.order_id is '订单号';
comment on column public.t_order.amount is '金额';
comment on column public.t_order.qty is '数量';
comment on column public.t_order.order_date is '下单日期';

alter table public.t_order add constraint pk_t_order primary key (order_id);

create index idx_t_order_01 on public.t_order (order_date);

create index idx_t_order_02 on public.t_order (order_id, order_date);
```

## 5. H2 完整示例

要点：H2 的主键列在建表时写 `not null`；时间戳用 `timestamp`，数值用 `numeric`。

```json
{
  "db": "h2",
  "schema": "public",
  "table": "T_ORDER",
  "tableDesc": "订单主表（H2 文件模式）",
  "fields": [
    { "name": "order_id", "desc": "订单号", "type": "字符型", "length": "32", "precision": "", "scale": "" },
    { "name": "amount", "desc": "金额", "type": "数值型", "length": "", "precision": "18", "scale": "4" },
    { "name": "qty", "desc": "数量", "type": "整型", "length": "", "precision": "", "scale": "" },
    { "name": "order_date", "desc": "下单日期", "type": "日期型", "length": "", "precision": "", "scale": "" },
    { "name": "created_at", "desc": "创建时间", "type": "时间戳", "length": "", "precision": "", "scale": "" }
  ],
  "pk": { "name": "pk_t_order", "fields": ["order_id"] },
  "indexes": [
    { "nameAuto": true, "fields": ["order_date"] }
  ]
}
```

生成 DDL：

```sql
create table public.t_order (
    order_id varchar(32) not null,
    amount numeric(18,4),
    qty int,
    order_date date,
    created_at timestamp
);

comment on table public.t_order is '订单主表（H2 文件模式）';
comment on column public.t_order.order_id is '订单号';
comment on column public.t_order.amount is '金额';
comment on column public.t_order.qty is '数量';
comment on column public.t_order.order_date is '下单日期';
comment on column public.t_order.created_at is '创建时间';

alter table public.t_order add constraint pk_t_order primary key (order_id);

create index idx_t_order_01 on public.t_order (order_date);
```

## 6. 场景配方

### 6.1 无主键

省略 `pk`，或写成 `"pk": { "fields": [] }`。不会生成 `alter table ... primary key`。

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

### 6.2 组合主键

```json
"pk": { "name": "pk_emp", "fields": ["emp_no", "emp_name"] }
```

主键字段顺序即 DDL 中的列顺序。主键字段必须已经在 `fields` 中定义。

### 6.3 唯一索引

```json
"indexes": [
  { "name": "uk_emp_no", "unique": true, "fields": ["emp_no"] }
]
```

生成 `create unique index uk_emp_no on scott.emp (emp_no);`。

### 6.4 自动索引名

```json
"indexes": [
  { "fields": ["emp_name"] },
  { "fields": ["hire_date", "emp_no"] }
]
```

生成 `idx_emp_01`、`idx_emp_02`。`nameAuto` 默认就是 `true`，可以不写。

### 6.5 自定义索引名

```json
"indexes": [
  { "name": "idx_emp_name", "nameAuto": false, "fields": ["emp_name"] }
]
```

`nameAuto: false` 且没有 `name` 会报 `E_INDEX_NAME_REQUIRED`。

### 6.6 只导出 Excel

CLI 的结果对象里 `excel.content` 就是完整 `.xls` 内容：

```bash
node -e "const fs=require('fs');const C=require('./src/core.js');const p=require('./.tmp/ctdutil-payload.json');const r=C.generate(p,{includeExcel:true,includeDdl:false});if(!r.ok){console.error(r.errors.map(e=>e.code).join(','));process.exit(2)};fs.writeFileSync('out/表结构.xls',r.excel.content,'utf8');console.log(r.excel.fileName)"
```

或者用 wrapper：

```bash
node skills/ctdutil/scripts/ctdutil-run.mjs --in .tmp/ctdutil-payload.json --excel-out out/表结构.xls
```

## 7. 反例（会被拦截或静默按普通索引处理）

| 写法 | 结果 | 正确写法 |
|---|---|---|
| `"type": "varchar"` | `E_TYPE_INVALID` | `"type": "字符型"` |
| `"type": "字符串"` | `E_TYPE_INVALID` | `"type": "字符型"` |
| `"name": "员工编号"` | `E_FIELD_NAME_INVALID` | `"name": "emp_no", "desc": "员工编号"` |
| `"table": "t-order"` | `E_TABLE_INVALID` | `"table": "t_order"` |
| `"length": 0` | `E_FIELD_LENGTH_INVALID` | `"length": 20` |
| `"precision": 10, "scale": 10` | `E_FIELD_SCALE_GE_PRECISION` | `"precision": 10, "scale": 2` |
| 索引字段与主键完全相同 | `E_INDEX_EQUALS_PK` | 删掉索引或换字段 |
| `"unique": "true"` | **静默按普通索引处理** | `"unique": true` |
| `"nameAuto": false` 且无 `name` | `E_INDEX_NAME_REQUIRED` | 补 `name` 或删掉 `nameAuto` |
| `"pk": { "fields": ["nope"] }` | `E_PK_FIELD_UNKNOWN` | 先定义 `nope` 字段 |
| `"fields": []` | `E_FIELD_EMPTY` | 至少一个字段 |
| `"db": "postgres"` | `E_DB_INVALID` | `oracle` / `gauss` / `mysql` / `h2` |

## 8. Windows 输入陷阱

- PowerShell 里 `Get-Content` 不加 `-Raw` 会按行数组输出，`JSON.parse` 失败；用 `Get-Content -Raw -Encoding utf8 p.json | node src/cli.js`，但更推荐 `--in`。
- Windows PowerShell 5.1 的 `Set-Content -Encoding utf8` 会写 BOM；CLI 的 `JSON.parse` 会失败（退出码 1）。用 Agent 的文件写入工具，或：
  ```powershell
  [IO.File]::WriteAllText('.tmp\p.json', $json, (New-Object Text.UTF8Encoding($false)))
  ```
- 控制台显示乱码通常只是代码页问题；以 UTF-8 读取结果文件即可。
