import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { comandos } from './verificar.mjs';

const arquivo = (nome) => fileURLToPath(new URL(nome, import.meta.url));

function projeto(verificacao) {
  const pasta = mkdtempSync(join(tmpdir(), 'trava teste '));
  if (verificacao) {
    mkdirSync(join(pasta, '.claude'));
    writeFileSync(join(pasta, '.claude', 'verificar.txt'), `# comentario\n${verificacao}\n`);
  }
  return pasta;
}

function rodar(pasta, ferramentas, extra = {}) {
  const transcript = join(pasta, 'transcript.jsonl');
  const linhas = [
    { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Edit' }] } }, // turno anterior
    { type: 'user', message: { content: 'faz isso' } },
    ...ferramentas.flatMap((name) => [
      { type: 'assistant', message: { content: [{ type: 'tool_use', name }] } },
      { type: 'user', message: { content: [{ type: 'tool_result' }] } },
    ]),
  ];
  writeFileSync(transcript, linhas.map((l) => JSON.stringify(l)).join('\n'));
  const entrada = { session_id: pasta.replace(/\W/g, ''), cwd: pasta, transcript_path: transcript, last_assistant_message: 'pronto', ...extra };
  const r = spawnSync(process.execPath, [arquivo('trava.mjs')], {
    input: JSON.stringify(entrada), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: pasta },
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout ? JSON.parse(r.stdout) : null;
}

const PASSA = 'node -e "process.exit(0)"';
const FALHA = 'node -e "console.log(\'quebrou aqui\'); process.exit(1)"';

test('conversa simples passa direto, sem rodar testes', () => assert.equal(rodar(projeto(FALHA), []), null));

test('teste falhando bloqueia e mostra o erro', () => {
  const r = rodar(projeto(FALHA), ['Edit'], { last_assistant_message: 'Conferido: tudo certo' });
  assert.equal(r.decision, 'block');
  assert.match(r.reason, /quebrou aqui/);
});

test('desiste depois de 3 tentativas e avisa a pessoa', () => {
  const p = projeto(FALHA);
  assert.equal(rodar(p, ['Edit']).decision, 'block');
  assert.equal(rodar(p, ['Edit'], { stop_hook_active: true }).decision, 'block');
  assert.equal(rodar(p, ['Edit'], { stop_hook_active: true }).decision, 'block');
  const r = rodar(p, ['Edit'], { stop_hook_active: true });
  assert.equal(r.decision, undefined);
  assert.match(r.systemMessage, /continuam falhando/);
  assert.equal(rodar(p, ['Edit']).decision, 'block'); // novo pedido zera a conta
});

test('trabalho sem "Conferido:" pede revisao uma vez so', () => {
  const p = projeto(PASSA);
  assert.match(rodar(p, ['Edit']).reason, /autocobranca/);
  assert.equal(rodar(p, ['Edit'], { stop_hook_active: true }), null);
});

test('resposta longa sem "Conferido:" tambem pede revisao', () =>
  assert.equal(rodar(projeto(), [], { last_assistant_message: 'a'.repeat(1600) }).decision, 'block'));

test('aceita Conferido, com ou sem negrito, e Nao conferido', () => {
  for (const m of ['Conferido: ok', '**Conferido:** ok', '**Conferido**: ok', 'Não conferido: sem acesso']) {
    assert.equal(rodar(projeto(PASSA), ['Edit'], { last_assistant_message: m }), null, m);
  }
});

test('espera os agentes em segundo plano', () =>
  assert.equal(rodar(projeto(FALHA), ['Edit'], { background_tasks: [{ type: 'subagent' }] }), null));

test('erro da propria trava avisa e nao prende', () => {
  const r = spawnSync(process.execPath, [arquivo('trava.mjs')], { input: 'nao e json', encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(JSON.parse(r.stdout).systemMessage, /nao verificou nada/);
});

test('descobre testes de Node e Python e ignora o teste vazio do npm', () => {
  const p = projeto();
  assert.deepEqual(comandos(p), []);
  writeFileSync(join(p, 'package.json'), JSON.stringify({ scripts: { test: 'echo "Error: no test specified" && exit 1' } }));
  assert.deepEqual(comandos(p), []);
  writeFileSync(join(p, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }));
  mkdirSync(join(p, 'tests'));
  writeFileSync(join(p, 'tests', 'test_a.py'), '');
  assert.equal(comandos(p).length, 2);
});

test('verificar.mjs sai com erro quando algo falha', () => {
  const sair = (v) => spawnSync(process.execPath, [arquivo('verificar.mjs'), projeto(v)], { encoding: 'utf8' });
  assert.equal(sair(PASSA).status, 0);
  assert.equal(sair(FALHA).status, 1);
  assert.match(sair().stdout, /Nenhum teste encontrado/);
});
