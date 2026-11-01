#!/usr/bin/env node
/**
 * ctdutil skill helper
 * ------------------------------------------------------------------
 * 薄封装：业务规则全部委托给项目内的 src/core.js，本文件只做
 * 「定位项目根 → 读载荷 → 调 Core.generate → 落盘 → 摘要输出」。
 *
 * 与 src/cli.js 的差异（有意为之）：
 *   - 默认不生成 Excel（避免把大段 XML 塞进 Agent 上下文）；
 *   - 默认按 --strict 口径：校验失败退出码 2；
 *   - 可以从任意 cwd 运行，自动向上查找 ctdutil 项目根；
 *   - 读载荷时容忍 UTF-8 BOM（CLI 本身不容忍）。
 *
 * 用法：
 *   node ctdutil-run.mjs --in payload.json
 *   node ctdutil-run.mjs --in payload.json --ddl-out out/emp.sql
 *   node ctdutil-run.mjs --in payload.json --excel-out out/emp.xls
 *   node ctdutil-run.mjs --in payload.json --ddl
 *   node ctdutil-run.mjs --in payload.json --json
 *   node ctdutil-run.mjs --schema
 *
 * 退出码：0 = ok；1 = 输入/用法/项目定位错误；2 = 校验未通过；3 = DDL/Excel 未落盘。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const HELP = [
  'ctdutil skill helper —— 表结构登记与 DDL 生成（薄封装，业务规则在 src/core.js）',
  '',
  '用法:',
  '  node ctdutil-run.mjs --in <payload.json> [--ddl-out <file>] [--excel-out <file>]',
  '                        [--allow-draft] [--ddl] [--json]',
  '  node ctdutil-run.mjs --schema',
  '  node ctdutil-run.mjs --help',
  '',
  '选项:',
  '  --in <file>       输入 JSON 载荷（也可把文件路径作为第一个位置参数）',
  '  --ddl-out <file>  校验通过后把 DDL 写入文件（默认拒绝草稿；不自动建目录）',
  '  --allow-draft     校验未通过时也允许写草稿 DDL',
  '  --excel-out <file> 校验通过后把 Excel（.xls）写入文件',
  '  --ddl             只把 DDL 打印到 stdout（失败时打印的是草稿，勿交付）',
  '  --json            把完整结果对象打印到 stdout',
  '  --schema          打印输入 JSON Schema',
  '  --help            显示本帮助',
  '',
  '环境变量:',
  '  CTDUTIL_ROOT      项目根目录；未设置时从 cwd / 脚本位置向上查找 package.json(name=ctdutil)',
  '',
  '退出码: 0 = ok; 1 = 输入/用法错误; 2 = 校验未通过; 3 = DDL/Excel 未落盘'
].join('\n');

function fail(message, code = 1) {
  process.stderr.write('[ctdutil] ' + message + '\n');
  process.exitCode = code;
}

function parseArgs(argv) {
  const opts = {
    in: null,
    ddlOut: null,
    excelOut: null,
    allowDraft: false,
    ddl: false,
    json: false,
    schema: false,
    help: false
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--schema') opts.schema = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--ddl') opts.ddl = true;
    else if (a === '--allow-draft') opts.allowDraft = true;
    else if (a === '--in' || a === '-i') {
      opts.in = argv[++i];
      if (opts.in == null) throw new Error('--in 缺少参数值');
    } else if (a === '--ddl-out') {
      opts.ddlOut = argv[++i];
      if (opts.ddlOut == null) throw new Error('--ddl-out 缺少参数值');
    } else if (a === '--excel-out') {
      opts.excelOut = argv[++i];
      if (opts.excelOut == null) throw new Error('--excel-out 缺少参数值');
    } else if (a.startsWith('-')) {
      throw new Error('未知选项：' + a);
    } else if (opts.in == null) {
      opts.in = a;
    } else {
      throw new Error('多余的参数：' + a);
    }
  }
  return opts;
}

/** 从 start 向上找 ctdutil 项目根（package.json name=ctdutil 且 src/core.js 存在） */
function findProjectRoot(start) {
  let cur = path.resolve(start);
  while (true) {
    const pkgFile = path.join(cur, 'package.json');
    const coreFile = path.join(cur, 'src', 'core.js');
    if (fs.existsSync(pkgFile) && fs.existsSync(coreFile)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
        if (pkg && pkg.name === 'ctdutil') return cur;
      } catch {
        // 忽略坏 package.json，继续向上
      }
    }
    const parent = path.dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}

function resolveRoot() {
  const roots = [];
  if (process.env.CTDUTIL_ROOT) roots.push(process.env.CTDUTIL_ROOT);
  roots.push(process.cwd());
  roots.push(__dirname);
  for (const start of roots) {
    const found = findProjectRoot(start);
    if (found) return found;
  }
  return null;
}

function readPayload(file) {
  const abs = path.resolve(file);
  if (!fs.existsSync(abs)) throw new Error('输入文件不存在：' + abs);
  let text = fs.readFileSync(abs, 'utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // 容忍 BOM
  if (!text.trim()) throw new Error('输入为空：' + abs);
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error('JSON 解析失败（' + abs + '）：' + e.message);
  }
}

function writeDdl(opts, result) {
  const abs = path.resolve(opts.ddlOut);
  const info = { path: abs, written: false, draft: !result.ok, reason: null };

  if (result.ddl == null) {
    info.reason = 'ddl-null';
    process.stderr.write('[ctdutil] DDL 未落盘：没有可写的 DDL → ' + abs + '\n');
    return info;
  }
  if (info.draft && !opts.allowDraft) {
    info.reason = 'draft-refused';
    process.stderr.write(
      '[ctdutil] 拒绝把草稿 DDL 写入文件（校验未通过）：' + abs + '\n' +
      '         草稿可能语法不完整、被误当交付物；确需写出请加 --allow-draft\n'
    );
    return info;
  }
  try {
    fs.writeFileSync(abs, result.ddl, 'utf8');
  } catch (e) {
    info.reason = 'write-failed';
    process.stderr.write('[ctdutil] DDL 写盘失败：' + abs + ' —— ' + e.message + '\n');
    return info;
  }
  info.written = true;
  if (info.draft) {
    process.stderr.write('[ctdutil] 已写出草稿 DDL（校验未通过 + --allow-draft，勿当交付物）：' + abs + '\n');
  }
  return info;
}

function writeExcel(opts, result) {
  const abs = path.resolve(opts.excelOut);
  const info = { path: abs, written: false, fileName: result.excel ? result.excel.fileName : null, reason: null };

  if (!result.excel) {
    info.reason = 'no-excel';
    process.stderr.write('[ctdutil] Excel 未落盘：校验未通过，没有 Excel 内容 → ' + abs + '\n');
    return info;
  }
  try {
    fs.writeFileSync(abs, result.excel.content, 'utf8');
  } catch (e) {
    info.reason = 'write-failed';
    process.stderr.write('[ctdutil] Excel 写盘失败：' + abs + ' —— ' + e.message + '\n');
    return info;
  }
  info.written = true;
  return info;
}

function summarize(result, opts) {
  const d = result.data || {};
  const pk = d.pk && d.pk.fields && d.pk.fields.length
    ? d.pk.name + '(' + d.pk.fields.join(',') + ')'
    : 'none';
  const where = [d.db || '?', (d.schema || '?') + '.' + (d.table || '?')].join(' | ');

  if (!result.ok) {
    process.stdout.write('FAIL  ctdutil ' + result.version + ' | ' + where + ' | ' + result.errors.length + ' error(s)\n');
    for (const e of result.errors) {
      const at = [];
      if (e.step != null) at.push('step ' + e.step);
      if (e.field) at.push(e.field);
      if (e.index != null) at.push('index ' + e.index);
      process.stdout.write('  - ' + e.code + (at.length ? ' [' + at.join(', ') + ']' : '') + ': ' + e.message + '\n');
    }
    process.stdout.write('Draft DDL was generated but is not a deliverable; fix errors and rerun.\n');
    return;
  }

  process.stdout.write(
    'OK  ctdutil ' + result.version + ' | ' + where +
    ' | fields=' + d.fields.length +
    ' pk=' + pk +
    ' indexes=' + d.indexes.length +
    ' | ddl=' + (result.ddl ? result.ddl.length + ' chars' : 'none') + '\n'
  );
  if (opts.ddlOut) {
    const info = result.ddlOut;
    process.stdout.write('DDL -> ' + info.path + (info.written ? ' (written)' : ' (NOT written: ' + info.reason + ')') + '\n');
  }
  if (opts.excelOut && result.excelOut) {
    const info = result.excelOut;
    process.stdout.write('Excel -> ' + info.path + (info.written ? ' (written)' : ' (NOT written: ' + info.reason + ')') + '\n');
  }
  process.stdout.write('Use --ddl to print only the DDL, or --json for the full result object.\n');
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    process.stderr.write('[ctdutil] ' + e.message + '\n\n' + HELP + '\n');
    process.exitCode = 1;
    return;
  }

  if (opts.help) {
    process.stdout.write(HELP + '\n');
    return;
  }

  const root = resolveRoot();
  if (!root) {
    fail('找不到 ctdutil 项目根（需要 package.json name=ctdutil 与 src/core.js）。请设置 CTDUTIL_ROOT 指向本项目根目录。');
    return;
  }

  const require = createRequire(import.meta.url);
  const Core = require(path.join(root, 'src', 'core.js'));

  if (opts.schema) {
    process.stdout.write(JSON.stringify(Core.jsonSchema(), null, 2) + '\n');
    return;
  }

  if (!opts.in) {
    process.stderr.write('[ctdutil] 缺少 --in <payload.json>\n\n' + HELP + '\n');
    process.exitCode = 1;
    return;
  }

  let payload;
  try {
    payload = readPayload(opts.in);
  } catch (e) {
    fail(e.message);
    return;
  }

  const result = Core.generate(payload, {
    includeDdl: true,
    includeExcel: Boolean(opts.excelOut)
  });

  if (opts.ddlOut) result.ddlOut = writeDdl(opts, result);
  if (opts.excelOut) result.excelOut = writeExcel(opts, result);

  if (opts.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } else if (opts.ddl) {
    if (!result.ok) {
      process.stderr.write('[ctdutil] 校验未通过；下面输出的是草稿 DDL，不可作为交付物。\n');
    }
    process.stdout.write((result.ddl == null ? '' : result.ddl) + '\n');
  } else {
    summarize(result, opts);
  }

  if (!result.ok) {
    process.exitCode = 2;
    return;
  }
  if (result.ddlOut && !result.ddlOut.written) {
    process.exitCode = 3;
    return;
  }
  if (result.excelOut && !result.excelOut.written) {
    process.exitCode = 3;
  }
}

main();
