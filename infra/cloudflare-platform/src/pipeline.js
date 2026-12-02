import { NonRetryableError } from 'cloudflare:workflows';
import { WorkflowEntrypoint } from 'cloudflare:workers';
import { ContainerProxy, Sandbox, getSandbox } from '@cloudflare/sandbox';
import { all, b64, decode, first, projectHost, run, scriptName, shaPattern, unseal, utf8, uuid } from './shared.js';
import { getArchive, installationToken } from './github.js';
import { deployAssets, deployOpenNext, normalizeAssets, sourceFiles } from './assets.js';

export { ContainerProxy };
export class BuildSandbox extends Sandbox {
  enableInternet = false;
  allowedHosts = ['registry.npmjs.org'];
  interceptHttps = true;
  sleepAfter = '2m';
}

const packer = `
const fs = require('node:fs');
const path = require('node:path');
const root = process.argv[1];
if (fs.realpathSync(root) !== root) throw Error('Output directory must be a regular directory.');
const files = Object.create(null);
let total = 0;
let count = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9_.@-]*$/.test(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    if (!entry.isFile()) continue;
    const stat = fs.statSync(full);
    total += stat.size;
    if (++count > 300 || total > 8000000 || stat.size > 2000000) throw Error('Asset limit exceeded.');
    files[path.relative(root, full)] = fs.readFileSync(full).toString('base64');
  }
}
walk(root);
process.stdout.write(JSON.stringify(files));
`;

const openNextPacker = `
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const root = process.argv[1];
if (!fs.existsSync(path.join(root, 'worker.js'))) throw Error('OpenNext output is missing worker.js.');
const modules = Object.create(null), assets = Object.create(null);
let moduleBytes=0, assetBytes=0, moduleCount=0, assetCount=0;
function walk(dir,target,prefix='') {
 for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
  if (!/^[A-Za-z0-9_][A-Za-z0-9_.@-]*$/.test(entry.name)) continue;
  const relative=prefix?prefix+'/'+entry.name:entry.name, full=path.join(dir,entry.name);
  if(entry.isSymbolicLink()) throw Error('OpenNext output may not contain symlinks.');
  if(entry.isDirectory()) { if(target===modules && !prefix && /^(?:assets|cache)$/.test(entry.name)) continue; walk(full,target,relative); continue; }
  if(!entry.isFile()) continue;
  const ext=entry.name.split('.').pop().toLowerCase();
  if(target===modules && !/^(?:js|mjs|cjs|json|wasm)$/.test(ext)) continue;
  const stat=fs.statSync(full);
  if(target===modules) { moduleBytes+=stat.size; if(++moduleCount>500||stat.size>10000000||moduleBytes>32000000) throw Error('OpenNext Worker module limits exceeded.'); target[relative]=fs.readFileSync(full).toString('base64'); }
  else { assetBytes+=stat.size; if(++assetCount>300||stat.size>2000000||assetBytes>8000000) throw Error('OpenNext asset limits exceeded.'); target[relative]=fs.readFileSync(full).toString('base64'); }
 }
}
walk(root,modules);
const assetRoot=path.join(root,'assets');
if(!fs.existsSync(assetRoot)||!fs.statSync(assetRoot).isDirectory()) throw Error('OpenNext assets directory is missing.');
walk(assetRoot,assets);
const gzipSize=zlib.gzipSync(Buffer.concat(Object.values(modules).map((value) => Buffer.from(value, 'base64')))).length;
if(gzipSize>8500000) throw Error('OpenNext Worker exceeds the compressed bundle safety limit.');
process.stdout.write(JSON.stringify({kind:'opennext',main_module:'worker.js',modules,assets}));
`;
const outputPattern = /^(?=.{1,96}$)[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/;
const safeShell = (value) => "'" + value.replaceAll("'", "'\\''") + "'";
function framework(files, selected) {
  if (selected !== 'auto') return selected;
  const manifest = files['package.json'] ? JSON.parse(decode.decode(files['package.json'])) : {};
  const deps = { ...manifest.devDependencies, ...manifest.dependencies };
  if (deps.astro) return 'astro';
  if (deps.next) return 'nextjs';
  return 'static';
}

async function buildInSandbox(env, files, output, logs, target) {
  if (target !== 'nextjs' && !outputPattern.test(output)) throw new Error('Invalid output directory.');
  if (!files['package-lock.json'] || !files['package.json']) throw new Error('Framework builds require npm package-lock.json.');
  if (env.FRAMEWORK_BUILDS !== 'enabled') throw new Error('Container framework builds are disabled until the operator verifies network policy.');
  const sandbox = getSandbox(env.BUILD_SANDBOX, `deploy-${uuid()}`);
  const root = '/workspace/source';
  try {
    const dirs = new Set([root]);
    for (const path of Object.keys(files)) {
      const relativeDir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
      if (relativeDir) dirs.add(`${root}/${relativeDir}`);
    }
    const init = await sandbox.exec(`mkdir -p ${[...dirs].map(safeShell).join(' ')}`, { timeout: 20_000 });
    if (!init.success) throw new Error('Could not initialize build sandbox.');
    for (const [path, bytes] of Object.entries(files)) {
      const written = await sandbox.writeFile(`${root}/${path}`, b64(bytes), { encoding: 'base64' });
      if (!written.success) throw new Error('Could not write source to build sandbox.');
    }
    const childEnv = { NPM_CONFIG_REGISTRY: 'https://registry.npmjs.org/', NEXT_TELEMETRY_DISABLED: '1', ASTRO_TELEMETRY_DISABLED: '1' };
    const commands = ['npm ci --ignore-scripts --no-audit --no-fund',
      target === 'nextjs' ? 'npx --yes @opennextjs/cloudflare@1.20.17 build' : 'npm run build'];
    for (const command of commands) {
      const result = await sandbox.exec(`(ulimit -f 524288 && ${command}) > /tmp/build.log 2>&1; result=$?; tail -c 48000 /tmp/build.log; exit "$result"`, {
        cwd: root, timeout: command.includes('opennextjs-cloudflare') ? 360_000 : target === 'nextjs' ? 240_000 : 150_000, env: childEnv,
      });
      logs.push(`$ ${command}\n${result.stdout.slice(-48_000)}`);
      if (!result.success) throw new Error(`${command} failed (exit ${result.exitCode}).`);
    }
    const packing = target === 'nextjs'
      ? `node -e ${safeShell(openNextPacker)} ${safeShell(`${root}/.open-next`)} > /tmp/artifact.json`
      : `node -e ${safeShell(packer)} ${safeShell(`${root}/${output}`)} > /tmp/artifact.json`;
    const result = await sandbox.exec(packing, { cwd: root, timeout: 30_000 });
    if (!result.success) throw new Error(target === 'nextjs' ? 'OpenNext Worker output could not be collected.' : 'Build output could not be collected. Astro requires static output.');
    const metadata = await sandbox.exec('wc -c < /tmp/artifact.json', { timeout: 10_000 });
    if (!metadata.success || !/^[0-9]+$/.test(metadata.stdout.trim()) || Number(metadata.stdout) > 55_000_000) throw new Error('Build artifact exceeds the platform limit.');
    const bundle = await sandbox.readFile('/tmp/artifact.json');
    if (!bundle.success || bundle.content.length > 55_000_000) throw new Error('Invalid build output.');
    const artifact = JSON.parse(bundle.content);
    return target === 'nextjs' ? artifact : normalizeAssets(artifact);
  } finally {
    await sandbox.destroy().catch(() => {});
  }
}
export class DeploymentWorkflow extends WorkflowEntrypoint {
  async run(event, step) {
    const env = this.env;
    const { id } = event.payload;
    const logKey = `logs/${id}.txt`;
    const artifactKey = `artifacts/${id}.json`;
    try {
      const row = await step.do('claim queue entry', async () => {
        const item = await first(env, `SELECT d.*,p.name,p.repo_full_name,p.repo_id,p.installation_id,p.framework,p.output_dir,
          p.deleted_at,p.suspended_at FROM deployments d JOIN projects p ON p.id=d.project_id WHERE d.id=?`, id);
        if (!item || !shaPattern.test(item.commit_sha) || item.deleted_at || item.suspended_at) throw new NonRetryableError('Deployment is unavailable.');
        if (item.status !== 'pending') return null;
        const claim = await run(env, `UPDATE deployments SET status='building',started_at=coalesce(started_at,unixepoch())
          WHERE id=? AND status='pending'`, id);
        return claim.meta?.changes === 1 ? item : null;
      });
      if (!row) return;
      await step.do('build pinned source', { retries: { limit: 0, delay: '1 second' }, timeout: '12 minutes' }, async () => {
        const logs = [`Building commit ${row.commit_sha}`];
        try {
          const token = await installationToken(env, row.installation_id, row.repo_id);
          const files = sourceFiles(await getArchive(row.repo_full_name, token, row.commit_sha));
          const detected = framework(files, row.framework);
          logs.push(`Framework: ${detected}`);
          let assets;
          if (detected === 'static') {
            const folder = row.output_dir || (files['public/index.html'] ? 'public' : '');
            const prefix = folder ? `${folder}/` : '';
            assets = normalizeAssets(Object.fromEntries(Object.entries(files)
              .filter(([path]) => path.startsWith(prefix)).map(([path, value]) => [path.slice(prefix.length), value])));
          } else {
            assets = await buildInSandbox(env, files, row.output_dir || 'dist', logs, detected);
          }
          if (detected === 'nextjs') {
            assets.commit = row.commit_sha;
            await env.BUILD_DATA.put(artifactKey, JSON.stringify(assets));
            logs.push(`Prepared ${Object.keys(assets.modules).length} Worker modules and ${Object.keys(assets.assets).length} assets.`);
          } else {
            assets['_aisdk-commit.json'] = b64(utf8.encode(JSON.stringify({ commit: row.commit_sha })));
            await env.BUILD_DATA.put(artifactKey, JSON.stringify(assets));
            logs.push(`Prepared ${Object.keys(assets).length} assets.`);
          }
        } catch (error) {
          logs.push(`Build failed: ${error.message.slice(0, 350)}`);
          throw error;
        } finally {
          await env.BUILD_DATA.put(logKey, logs.join('\n'));
          await run(env, 'UPDATE deployments SET build_log_key=? WHERE id=?', logKey, id);
        }
      });
      await step.do('publish immutable worker', { retries: { limit: 2, delay: '10 seconds' }, timeout: '4 minutes' }, async () => {
        const artifact = await env.BUILD_DATA.get(artifactKey);
        if (!artifact) throw new Error('Build artifact was not found.');
        const vars = await all(env, 'SELECT key,value_encrypted FROM env_vars WHERE project_id=?', row.project_id);
        const bindings = await Promise.all(vars.map(async (variable) => ({
          name: variable.key, type: 'secret_text', text: await unseal(env, variable.value_encrypted, `${row.project_id}:${variable.key}`),
        })));
        const output = await artifact.json();
        if (output.kind === 'opennext') await deployOpenNext(env, scriptName(id), output, bindings);
        else await deployAssets(env, scriptName(id), output, bindings);
      });
      await step.do('promote routing', async () => {
        const url = `https://${projectHost(row.name, env)}/`;
        await env.DB.batch([
          env.DB.prepare(`UPDATE projects SET active_deployment_id=? WHERE id=? AND deleted_at IS NULL AND suspended_at IS NULL
            AND coalesce((SELECT seq FROM deployments WHERE id=projects.active_deployment_id),0)<=?`).bind(id, row.project_id, row.seq),
          env.DB.prepare(`UPDATE deployments SET status=CASE WHEN (SELECT active_deployment_id FROM projects WHERE id=?)=?
            THEN 'success' ELSE 'superseded' END,artifact_key=?,url=?,finished_at=unixepoch() WHERE id=?`)
            .bind(row.project_id, id, artifactKey, url, id),
        ]);
        const active = await first(env, 'SELECT active_deployment_id FROM projects WHERE id=? AND deleted_at IS NULL AND suspended_at IS NULL', row.project_id);
        if (active?.active_deployment_id === id) {
          await env.ROUTES.put(projectHost(row.name, env), scriptName(id)).catch(() => {});
          const domains = await all(env, "SELECT domain FROM custom_domains WHERE project_id=? AND status='active'", row.project_id);
          await Promise.all(domains.map(({domain}) => env.ROUTES.put(domain, scriptName(id)).catch(() => {})));
        }
      });
    } catch (error) {
      await step.do('record failed deployment', async () => {
        const old = await env.BUILD_DATA.get(logKey);
        const detail = (await old?.text()) ?? '';
        await env.BUILD_DATA.put(logKey, detail + `\nDeployment failed: ${error.message.slice(0, 350)}`);
        await run(env, "UPDATE deployments SET status='failed',finished_at=unixepoch(),build_log_key=? WHERE id=? AND status IN ('pending','building')", logKey, id);
      });
      throw error;
    }
  }
}
