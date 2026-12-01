/**
 * 发布门卫：默认只允许保存草稿。任何最终发表动作都必须经过这里。
 */
function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) {
      args._.push(token);
      continue;
    }
    const pair = token.slice(2).split(/=(.*)/s);
    const key = pair[0];
    if (!key) throw new Error('参数名不能为空');
    if (pair[1] !== undefined) {
      args[key] = pair[1];
    } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
      args[key] = argv[++i];
    } else {
      args[key] = true;
    }
  }
  return args;
}

function resolveMode(args) {
  if (args.publish && args.schedule) throw new Error('--publish 与 --schedule 不能同时使用');
  if (args.immediate && !args.publish) {
    throw new Error('--immediate 已废弃且不能单独发表；请改用 --publish');
  }
  if (args.schedule) return 'schedule';
  if (args.publish) return 'publish';
  return 'draft';
}

function numberInRange(value, name, min, max) {
  if (value === undefined || value === true || value === '') {
    throw new Error(`--schedule 需要 --${name}`);
  }
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new Error(`--${name} 必须是 ${min}-${max} 的整数`);
  }
  return number;
}

function validateSchedule(args, now = new Date()) {
  const day = numberInRange(args.day, 'day', 1, 31);
  const hour = numberInRange(args.hour, 'hour', 0, 23);
  const minute = args.minute === undefined ? 0 : numberInRange(args.minute, 'minute', 0, 59);
  const month = args.month === undefined ? null : numberInRange(args.month, 'month', 1, 12);
  const targetMonth = month || now.getMonth() + 1;
  let target = new Date(now.getFullYear(), targetMonth - 1, day, hour, minute, 0, 0);
  if (!month && target < now) target = new Date(now.getFullYear(), targetMonth, day, hour, minute, 0, 0);
  if (target.getDate() !== day) throw new Error(`目标日 ${targetMonth}-${day} 不存在`);
  const diffMs = target - now;
  if (diffMs < 0) throw new Error('目标时间已过去');
  if (diffMs > 14 * 86400000) throw new Error(`目标时间超出 14 天可选窗口（距今 ${Math.ceil(diffMs / 86400000)} 天）`);
  return { day, hour, minute, month: target.getMonth() + 1, target, diffDays: Math.ceil(diffMs / 86400000) };
}

function assertMayPublish(mode) {
  if (mode !== 'publish' && mode !== 'schedule') {
    throw new Error('默认草稿模式禁止发表；请显式传入 --publish 或 --schedule');
  }
}

module.exports = { parseArgs, resolveMode, validateSchedule, assertMayPublish };
