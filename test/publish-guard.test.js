const test = require('node:test');
const assert = require('node:assert/strict');
const { parseArgs, resolveMode, validateSchedule, assertMayPublish } = require('../scripts/publish-guard');

const now = new Date(2026, 0, 1, 8, 0, 0, 0);

test('无发表开关时为草稿模式', () => {
  assert.equal(resolveMode(parseArgs(['--file', 'a.mp4', '--title', 't'])), 'draft');
  assert.equal(resolveMode(parseArgs(['--day', '2', '--hour', '7'])), 'draft');
  assert.throws(() => assertMayPublish('draft'), /默认草稿模式/);
});

test('仅 --immediate 不能触发发表', () => {
  assert.throws(() => resolveMode(parseArgs(['--immediate'])), /已废弃/);
});

test('--publish 为立即发表模式', () => {
  assert.equal(resolveMode(parseArgs(['--publish'])), 'publish');
  assert.doesNotThrow(() => assertMayPublish('publish'));
});

test('--schedule 缺少 day/hour 会报错', () => {
  const args = parseArgs(['--schedule']);
  assert.equal(resolveMode(args), 'schedule');
  assert.throws(() => validateSchedule(args, now), /需要 --day/);
  assert.throws(() => validateSchedule(parseArgs(['--schedule', '--day', '2']), now), /需要 --hour/);
});

test('--schedule 带合法 day/hour 为定时发表模式', () => {
  const args = parseArgs(['--schedule', '--month', '1', '--day', '2', '--hour', '7', '--minute', '30']);
  assert.equal(resolveMode(args), 'schedule');
  const plan = validateSchedule(args, now);
  assert.equal(plan.month, 1);
  assert.equal(plan.day, 2);
  assert.equal(plan.hour, 7);
  assert.equal(plan.minute, 30);
});

test('定时窗口最多 14 天', () => {
  assert.doesNotThrow(() => validateSchedule({ month: 1, day: 15, hour: 8 }, now));
  assert.throws(() => validateSchedule({ month: 1, day: 16, hour: 8 }, now), /14 天/);
});

test('reschedule 的旧位置参数不带 --publish 仍为草稿模式', () => {
  const args = parseArgs(['24', '1', '2', '07', '00']);
  assert.deepEqual(args._, ['24', '1', '2', '07', '00']);
  assert.equal(resolveMode(args), 'draft');
  assert.throws(() => assertMayPublish(resolveMode(args)), /默认草稿模式/);
});
