import { env } from '../config/env';

type Level = 'debug' | 'info' | 'warn' | 'error';

const LEVELS: Record<Level, number> = { debug: 0, info: 1, warn: 2, error: 3 };
const MIN_LEVEL: Level = env.NODE_ENV === 'production' ? 'info' : 'debug';

function log(level: Level, message: string, meta?: Record<string, unknown>) {
  if (LEVELS[level] < LEVELS[MIN_LEVEL]) return;

  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: message,
    ...(meta && { meta }),
  };

  const output = env.NODE_ENV === 'production' ? JSON.stringify(entry) : formatDev(entry);

  if (level === 'error') {
    process.stderr.write(output + '\n');
  } else {
    process.stdout.write(output + '\n');
  }
}

function formatDev(entry: ReturnType<typeof Object.assign>) {
  const colors: Record<Level, string> = {
    debug: '\x1b[37m',
    info: '\x1b[36m',
    warn: '\x1b[33m',
    error: '\x1b[31m',
  };
  const reset = '\x1b[0m';
  const color = colors[entry.level as Level] ?? '';
  const meta = entry.meta ? ' ' + JSON.stringify(entry.meta) : '';
  return `${color}[${entry.level.toUpperCase()}]${reset} ${entry.ts} ${entry.msg}${meta}`;
}

export const logger = {
  debug: (msg: string, meta?: Record<string, unknown>) => log('debug', msg, meta),
  info: (msg: string, meta?: Record<string, unknown>) => log('info', msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => log('warn', msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => log('error', msg, meta),
};
