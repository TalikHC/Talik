import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const instalador = fileURLToPath(new URL('instalar.mjs', import.meta.url));
const nova = () => mkdtempSync(join(tmpdir(), 'claude config '));
const rodar = (dir, ...args) =>
  spawnSync(process.execPath, [instalador, ...(args.length ? args : ['--sem-ecc'])], { encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: dir } });
const ler = (dir, nome) => readFileSync(join(dir, nome), 'utf8');

test('instala do zero e a trava instalada funciona', () => {
  const dir = nova();
  assert.equal(rodar(dir).status, 0);
  assert.equal(ler(dir, 'CLAUDE.md'), '@pacotao/CLAUDE.md\n');
  assert.ok(existsSync(join(dir, 'agents', 'conferente.md')));
  assert.ok(existsSync(join(dir, 'skills', 'i-have-adhd', 'SKILL.md')));
  for (const s of ['grill-me', 'impeccable', 'whatsapp-clientes']) for (const f of ['SKILL.md', 'guide.md', 'LICENSE']) assert.ok(existsSync(join(dir, 'skills', s, f)), `${s}/${f}`);
  assert.match(ler(dir, 'TRAVAS.md'), /quer que eu pare/);
  const lembrar = JSON.parse(ler(dir, 'settings.json')).hooks.UserPromptSubmit[0].hooks[0];
  const l = spawnSync(lembrar.command, lembrar.args, { input: JSON.stringify({ cwd: dir, prompt: 'oi' }), encoding: 'utf8' });
  assert.match(JSON.parse(l.stdout).hookSpecificOutput.additionalContext, /quer que eu pare/);
  const { command, args } = JSON.parse(ler(dir, 'settings.json')).hooks.Stop[0].hooks[0];
  const r = spawnSync(command, args, { input: JSON.stringify({ session_id: 'x', cwd: dir, last_assistant_message: 'oi' }), encoding: 'utf8' });
  assert.equal(JSON.parse(r.stdout).decision, 'block');
});

test('mantem o que ja existia, nao duplica, e remover devolve tudo', () => {
  const dir = nova();
  const config = { model: 'opus', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'meu' }] }], PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'outro' }] }] } };
  writeFileSync(join(dir, 'settings.json'), JSON.stringify(config));
  writeFileSync(join(dir, 'CLAUDE.md'), 'Minha regra\n');
  rodar(dir);
  const primeira = [ler(dir, 'settings.json'), ler(dir, 'CLAUDE.md')];
  rodar(dir);
  assert.deepEqual([ler(dir, 'settings.json'), ler(dir, 'CLAUDE.md')], primeira);
  assert.equal(JSON.parse(primeira[0]).hooks.Stop.length, 2);
  assert.match(primeira[1], /^Minha regra\n\n@pacotao/);
  assert.deepEqual(JSON.parse(ler(dir, 'settings.json.antes-do-pacotao')), config);

  assert.equal(rodar(dir, '--remover').status, 0);
  assert.deepEqual(JSON.parse(ler(dir, 'settings.json')), config);
  assert.equal(ler(dir, 'CLAUDE.md'), 'Minha regra\n');
  assert.ok(!existsSync(join(dir, 'pacotao')) && !existsSync(join(dir, 'agents', 'conferente.md')) && !existsSync(join(dir, 'TRAVAS.md')));
});

test('atualizar e remover preservam as regras que o dono escreveu', () => {
  const dir = nova();
  rodar(dir);
  writeFileSync(join(dir, 'TRAVAS.md'), '- minha regra\n');
  rodar(dir);
  rodar(dir, '--remover');
  assert.equal(ler(dir, 'TRAVAS.md'), '- minha regra\n');
});

test('com settings.json quebrado, nao altera nada', () => {
  const dir = nova();
  writeFileSync(join(dir, 'settings.json'), '{ quebrado');
  assert.equal(rodar(dir).status, 1);
  assert.equal(ler(dir, 'settings.json'), '{ quebrado');
  assert.ok(!existsSync(join(dir, 'pacotao')));
});

test('nao passa por cima de um agente de mesmo nome', () => {
  const dir = nova();
  mkdirSync(join(dir, 'agents'));
  writeFileSync(join(dir, 'agents', 'conferente.md'), 'meu agente');
  assert.equal(rodar(dir).status, 1);
  assert.equal(ler(dir, 'agents/conferente.md'), 'meu agente');
});

test('mantem uma skill de mesmo nome que ja era do dono, tambem ao remover', () => {
  const dir = nova();
  mkdirSync(join(dir, 'skills', 'grill-me'), { recursive: true });
  writeFileSync(join(dir, 'skills', 'grill-me', 'SKILL.md'), 'minha');
  assert.match(rodar(dir).stdout, /Mantive a sua skills.grill-me/);
  rodar(dir);
  assert.equal(ler(dir, 'skills/grill-me/SKILL.md'), 'minha');
  rodar(dir, '--remover');
  assert.equal(ler(dir, 'skills/grill-me/SKILL.md'), 'minha');
  assert.ok(!existsSync(join(dir, 'skills', 'impeccable')));
});

test('atualiza uma instalacao antiga, de antes da lista', () => {
  const dir = nova();
  rodar(dir);
  rmSync(join(dir, 'pacotao', 'instalados.json'));
  rmSync(join(dir, 'skills', 'grill-me'), { recursive: true });
  assert.equal(rodar(dir).status, 0);
  assert.ok(existsSync(join(dir, 'skills', 'grill-me', 'guide.md')));
});

test('remover deixa a pasta exatamente como estava', () => {
  for (const antes of [{}, { 'settings.json': '{\n  "model": "opus"\n}\n' }, { 'CLAUDE.md': 'Minha regra\n' }]) {
    const dir = nova();
    for (const [nome, texto] of Object.entries(antes)) writeFileSync(join(dir, nome), texto);
    rodar(dir);
    rodar(dir);
    assert.equal(rodar(dir, '--remover').status, 0);
    assert.deepEqual(Object.fromEntries(readdirSync(dir).map((n) => [n, ler(dir, n)])), antes);
  }
});

test('remover guarda a copia antiga se a configuracao mudou depois', () => {
  const dir = nova();
  writeFileSync(join(dir, 'settings.json'), '{"model":"opus"}');
  rodar(dir);
  writeFileSync(join(dir, 'settings.json'), ler(dir, 'settings.json').replace('opus', 'sonnet'));
  rodar(dir, '--remover');
  assert.equal(JSON.parse(ler(dir, 'settings.json')).model, 'sonnet');
  assert.equal(ler(dir, 'settings.json.antes-do-pacotao'), '{"model":"opus"}');
});

test('content-principles: guarda a do dono e so remove a que veio daqui', () => {
  const dir = nova();
  const skill = join(dir, 'skills', 'content-principles');
  mkdirSync(skill, { recursive: true });
  writeFileSync(join(skill, 'SKILL.md'), 'minha');
  assert.match(rodar(dir).stdout, /Mantive a sua skills.content-principles/);
  rodar(dir, '--remover');
  assert.equal(ler(dir, 'skills/content-principles/SKILL.md'), 'minha');
});
