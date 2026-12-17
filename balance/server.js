import {fork} from 'node:child_process';
import {createHash, randomUUID} from 'node:crypto';
import {mkdir, readFile, readdir, rename, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {settings} from './simulation.js';
import {newReport, record} from './report.js';

const port = Number(process.env.BALANCE_PORT || 3100);
const history = new URL('../data/balance/', import.meta.url);
const file = name => new URL(name, import.meta.url);
const assets = new Map([
  ['/', ['index.html','text/html']],
  ['/app.js', ['app.js','text/javascript']],
  ['/style.css', ['style.css','text/css']],
  ['/engine.js', ['../src/engine.js','text/javascript']],
  ['/favicon.svg', ['../public/favicon.svg','image/svg+xml']],
]);
await mkdir(history,{recursive:true});
let job = null;
let latest = null;
const reports = new Map();

function summary(report) {
  const {id, config, version, started, ended, status, error} = report;
  return {id, config, version, started, ended, status, error,
    completed:report.matches.length, failed:report.issues.length};
}
for (const name of await readdir(history)) {
  if (!/^[a-f0-9-]{36}\.json$/.test(name)) continue;
  try {
    const saved = JSON.parse(await readFile(new URL(name,history),'utf8'));
    if (saved.id + '.json' === name) reports.set(saved.id, summary(saved));
  } catch {
    console.warn('无法读取分析报告',name);
  }
}

async function finish(task, code) {
  const {report} = task;
  report.ended = Date.now();
  const total = report.matches.length + report.issues.length;
  if (task.cancelled) report.status = 'cancelled';
  else if (code !== 0 || total < report.config.games || report.error) {
    report.status = 'failed';
    report.error ||= report.issues.at(-1)?.issue || '模拟进程提前退出';
  } else report.status = 'done';
  latest = report;
  try {
    if (total) {
      const tmp = new URL(report.id + '.tmp',history);
      await writeFile(tmp, JSON.stringify(report));
      await rename(tmp, new URL(report.id + '.json',history));
      reports.set(report.id, summary(report));
    }
  } catch (error) {
    report.error = '报告暂存于内存，写入失败：' + error.message;
  } finally {
    job = null;
  }
}

function start(config, version) {
  const report = newReport(randomUUID(), config, version);
  const child = fork(fileURLToPath(file('worker.js')), [], {windowsHide:true});
  const task = job = {report,child};
  child.on('message', match => record(report, match));
  child.on('error', error => {report.error = error.message;});
  child.once('close', code => finish(task, code));
  child.send(config);
  return summary(report);
}

async function body(req) {
  if (req.headers['content-type'] !== 'application/json') throw Error('请求格式不正确');
  let data = '';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 4096) throw Error('请求过长');
  }
  return JSON.parse(data);
}

const server = createServer(async (req,res) => {
  const host = req.headers.host;
  const send = (data, status=200) => {
    res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify(data));
  };
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  if (!['127.0.0.1:'+port, 'localhost:'+port].includes(host) ||
      (req.headers.origin && req.headers.origin !== 'http://' + host)) return send({error:'仅限本机访问'},403);
  const path = req.url;
  try {
    if (req.method === 'GET' && assets.has(path)) {
      const [name,type] = assets.get(path);
      const content = await readFile(file(name));
      res.writeHead(200, {'Content-Type':type+'; charset=utf-8'});
      return res.end(content);
    }
    if (req.method === 'GET' && path === '/status') {
      return send({active:job ? summary(job.report) : null, latest:latest && summary(latest),
        reports:[...reports.values()].sort((a,b)=>b.started-a.started)});
    }
    if (req.method === 'GET' && path.startsWith('/reports/')) {
      const id = path.slice('/reports/'.length);
      if (id === job?.report.id) return send(job.report);
      if (id === latest?.id) return send(latest);
      if (reports.has(id)) return send(JSON.parse(await readFile(new URL(id+'.json',history),'utf8')));
    }
    if (req.method === 'POST' && path === '/start') {
      const config = settings(await body(req));
      const engine = await readFile(file('../src/engine.js'));
      const version = createHash('sha256').update(engine).digest('hex').slice(0,8);
      if (job) return send({error:'已有模拟正在运行'},409);
      return send(start(config,version),202);
    }
    if (req.method === 'POST' && path === '/stop') {
      const {id} = await body(req);
      if (job && id === job.report.id && !job.report.ended) {
        job.cancelled = true;
        job.child.kill();
      }
      return send({ok:true});
    }
    send({error:'未找到对应报告或页面'},404);
  } catch (error) {
    send({error:error.message},400);
  }
});
server.listen(port,'127.0.0.1', () => console.log('飞行棋平衡分析  http://127.0.0.1:'+port));
