import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const WORKER = path.join(ROOT, 'scripts/pob2-runtime-worker.py');
const DEPENDENCY = process.env.POB2_HOME || path.join(ROOT, 'node_modules');
const ARCHIVE = path.join(DEPENDENCY, 'pob2.zip');
const PORTABLE = path.join(DEPENDENCY, 'pob2-python/python.exe');
const PIN = '7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8';

export function createPob2Runtime(options = {}) {
  const python = options.python ?? (existsSync(PORTABLE) ? PORTABLE : 'python');
  const timeoutMs = options.timeoutMs ?? 30_000;
  let worker, serial = Promise.resolve(), closed = false, lastError = null;

  function terminate(current, error) {
    if (!current) return;
    if (worker === current) worker = undefined;
    current.reject?.(error);
    current.reject = undefined;
    if (current.child.exitCode === null) current.child.kill();
  }

  function start() {
    if (closed) throw Error('PoB2 runtime is closed');
    if (worker) return worker;
    if (!existsSync(ARCHIVE)) throw Error('Pinned PoB2 archive is unavailable. See setup instructions.');
    mkdirSync(DEPENDENCY, { recursive: true });
    const work = mkdtempSync(path.join(DEPENDENCY, 'pob2-worker-'));
    const child = spawn(python, [WORKER], { cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
      env: { ...process.env, POB2_WORKER_DIR: work, POB2_ARCHIVE: ARCHIVE } });
    options.onSpawn?.(child);
    const current = { child, buffer: '', ready: false };
    worker = current;
    function fail(error) { lastError = error.message; terminate(current, error); }
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      current.buffer += chunk;
      if (current.buffer.length > 1_000_000) return fail(Error('Oversized PoB2 response'));
      let newline;
      while ((newline = current.buffer.indexOf('\n')) >= 0) {
        const line = current.buffer.slice(0, newline);
        current.buffer = current.buffer.slice(newline + 1);
        let msg;
        try { msg = JSON.parse(line); } catch { return fail(Error('Malformed PoB2 response')); }
        if (!current.ready) {
          if (msg.type !== 'ready' || msg.archiveSha256 !== PIN) return fail(Error('Incompatible PoB2 runtime'));
          current.ready = true;
          current.resolve?.(msg);
        } else if (current.resolve) current.resolve(msg);
        else return fail(Error('Unexpected PoB2 response'));
      }
    });
    child.stderr.on('data', chunk => { lastError = String(chunk).slice(-500); });
    child.on('error', fail);
    child.stdin.on('error', fail);
    child.on('exit', code => fail(Error(`PoB2 worker exited (${code})${lastError ? ': ' + lastError : ''}`)));
    current.cleanup = new Promise(resolve => child.once('close', () => {
      rm(work, { recursive: true, force: true, maxRetries: 3 }).then(resolve, resolve);
    }));
    return current;
  }

  function receive(current, signal, send) {
    return new Promise((resolve, reject) => {
      const finish = (error, value) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        current.resolve = current.reject = undefined;
        if (error) reject(error); else resolve(value);
      };
      const abort = () => terminate(current, Error('PoB2 evaluation cancelled'));
      const timer = setTimeout(() => terminate(current, Error('PoB2 evaluation timed out')), timeoutMs);
      current.resolve = value => finish(null, value);
      current.reject = error => finish(error);
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) return abort();
      if (send) current.child.stdin.write(send, error => { if (error) terminate(current, error); });
    });
  }

  function evaluate(request, { signal } = {}) {
    const run = async () => {
      if (signal?.aborted) throw Error('PoB2 evaluation cancelled');
      if (closed) throw Error('PoB2 runtime is closed');
      if (!request || typeof request.requestId !== 'string' || typeof request.xml !== 'string' || ![1, 2].includes(request.weaponSet)) throw TypeError('Invalid native request');
      const body = JSON.stringify(request) + '\n';
      if (Buffer.byteLength(body) > 4_500_000) throw TypeError('Oversized native request');
      const current = start();
      if (!current.ready) await receive(current, signal);
      const reply = await receive(current, signal, body);
      if (reply.requestId !== request.requestId || !['result', 'error'].includes(reply.type)) {
        terminate(current, Error('PoB2 response identity mismatch'));
        throw Error('PoB2 response identity mismatch');
      }
      if (reply.type === 'error') throw Error(reply.error);
      lastError = null;
      return reply.result;
    };
    const result = serial.then(run, run);
    serial = result.catch(() => {});
    if (!signal) return result;
    return new Promise((resolve, reject) => {
      const abort = () => reject(Error('PoB2 evaluation cancelled'));
      signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) abort();
      result.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    });
  }
  return {
    status: async () => {
      const ready = worker?.ready === true;
      const available = !closed && existsSync(ARCHIVE) && (!lastError || ready);
      return { available, ready, state: closed ? 'closed' : ready ? 'ready' : available ? 'provisioned' : 'unavailable',
        error: lastError ?? (!existsSync(ARCHIVE) ? 'Pinned PoB2 archive is unavailable.' : null) };
    },
    evaluate,
    close: async () => {
      closed = true;
      const current = worker;
      if (!current) return;
      terminate(current, Error('PoB2 runtime closed'));
      await current.cleanup;
    },
  };
}
