// Chỉ dùng khi chạy máy local: gọi hàm SQL qua psql.
import { spawn } from 'node:child_process';
import { UserError } from '../lib/db.js';

export function localDb(url = process.env.DATABASE_URL) {
  return (fn, params = {}) => new Promise((resolve, reject) => {
    if (!/^sr_[a-z_]+$/.test(fn)) return reject(new Error('bad fn'));
    const child = spawn('psql', [url, '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose',
      '-v', `p=${JSON.stringify(params)}`]);
    let out = '', err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      if (code === 0) return resolve(JSON.parse(out.trim() || 'null'));
      const m = /ERROR:\s+P0001: (.*)/.exec(err);
      reject(m ? new UserError(m[1]) : new Error(err));
    });
    child.stdin.end(`select ${fn}(:'p'::jsonb);\n`);
  });
}
