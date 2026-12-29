import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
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

// Finge ser o segundo Claude: guarda o que recebeu e devolve o veredito escolhido.
const BOM = JSON.stringify({ aprovado: true, motivo: 'tudo certo' });
const RUIM = JSON.stringify({ aprovado: false, motivo: 'faltou testar', problemas: ['nao testou o preco'] });
function claudeFalso(pasta, veredito) {
  const falso = join(pasta, 'claude-falso');
  writeFileSync(falso, `#!/usr/bin/env node
require('fs').writeFileSync(${JSON.stringify(join(pasta, 'recebido'))}, require('fs').readFileSync(0));
console.log(${JSON.stringify(veredito)});`, { mode: 0o755 });
  return falso;
}

function rodar(pasta, ferramentas, extra = {}, veredito = BOM) {
  const transcript = join(pasta, 'transcript.jsonl');
  const linhas = [
    { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Edit' }] } }, // turno anterior
    { type: 'user', message: { content: 'faz isso aqui' } },
    ...ferramentas.flatMap((name) => [
      { type: 'assistant', message: { content: [{ type: 'tool_use', name }] } },
      { type: 'user', message: { content: [{ type: 'tool_result' }] } },
    ]),
  ];
  writeFileSync(transcript, linhas.map((l) => JSON.stringify(l)).join('\n'));
  const entrada = { session_id: pasta.replace(/\W/g, ''), cwd: pasta, transcript_path: transcript, last_assistant_message: 'pronto', ...extra };
  const { PACOTAO_JUIZ: _, ...ambiente } = process.env;
  const r = spawnSync(process.execPath, [arquivo('trava.mjs')], {
    input: JSON.stringify(entrada), encoding: 'utf8', env: { ...ambiente, CLAUDE_PROJECT_DIR: pasta, CLAUDE_CODE_EXECPATH: claudeFalso(pasta, veredito) },
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout ? JSON.parse(r.stdout) : null;
}

const PASSA = 'node -e "process.exit(0)"';
const FALHA = 'node -e "console.log(\'quebrou aqui\'); process.exit(1)"';

test('toda mensagem e cobrada, ate conversa simples, sem rodar os testes', () => {
  const p = projeto(FALHA);
  assert.match(rodar(p, []).reason, /autocobranca/);
  assert.match(rodar(p, [], { last_assistant_message: 'Oi! Conferido: nada a testar' }).systemMessage, /aprovada/);
});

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
  assert.match(rodar(p, ['Edit'], { stop_hook_active: true }).systemMessage, /aprovada/);
});

test('aceita Conferido, com ou sem negrito, e Nao conferido', () => {
  for (const m of ['Conferido: ok', '**Conferido:** ok', '**Conferido**: ok', 'Não conferido: sem acesso']) {
    assert.equal(rodar(projeto(PASSA), ['Edit'], { last_assistant_message: m }).decision, undefined, m);
  }
});

test('juiz reprova, manda refazer 2 vezes e depois avisa a pessoa', () => {
  const p = projeto(PASSA);
  const m = { last_assistant_message: 'Conferido: ok' };
  assert.match(rodar(p, ['Edit'], m, RUIM).reason, /nao testou o preco/);
  assert.equal(rodar(p, ['Edit'], { ...m, stop_hook_active: true }, RUIM).decision, 'block');
  const r = rodar(p, ['Edit'], { ...m, stop_hook_active: true }, RUIM);
  assert.equal(r.decision, undefined);
  assert.match(r.systemMessage, /REPROVADA/);
});

test('juiz recebe o pedido, as acoes e a resposta deste turno', () => {
  const p = projeto(PASSA);
  rodar(p, ['Bash'], { last_assistant_message: 'Conferido: minha prova' });
  const recebido = readFileSync(join(p, 'recebido'), 'utf8');
  for (const parte of ['faz isso aqui', 'ACAO Bash', 'minha prova']) assert.ok(recebido.includes(parte), parte);
  assert.ok(!recebido.includes('ACAO Edit')); // era do turno anterior
});

test('juiz que nao responde direito avisa, nunca finge aprovacao', () => {
  const r = rodar(projeto(PASSA), ['Edit'], { last_assistant_message: 'Conferido: ok' }, 'sei la');
  assert.match(r.systemMessage, /NAO avaliou/);
});

test('dentro do juiz a trava nao roda de novo', () => {
  const r = spawnSync(process.execPath, [arquivo('trava.mjs')], { input: '{}', encoding: 'utf8', env: { ...process.env, PACOTAO_JUIZ: '1' } });
  assert.equal(r.stdout, '');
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
