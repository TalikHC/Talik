// Instala o pacotao no computador, valendo para todos os projetos do Claude Code.
//   node instalar.mjs            instala ou atualiza
//   node instalar.mjs --remover  tira tudo o que este instalador colocou
// Mantem o que ja existe em ~/.claude e guarda copia dos arquivos que altera.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const claude = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
const pasta = join(claude, 'pacotao');
const config = join(claude, 'settings.json');
const memoria = join(claude, 'CLAUDE.md');
const caminho = (nome) => join(pasta, nome).replaceAll('\\', '/');
const HOOKS = {
  UserPromptSubmit: { args: [caminho('lembrar.mjs')], timeout: 30 },
  PreToolUse: { args: [caminho('porteiro.mjs')], timeout: 30 },
  Stop: { args: [caminho('trava.mjs')], timeout: 600, statusMessage: 'Conferindo antes de entregar...' },
};
const travas = join(claude, 'TRAVAS.md'); // as regras sao do dono: atualizar nao passa por cima
const IMPORTA = '@pacotao/CLAUDE.md';
const EXTRAS = [['agents', 'conferente.md'], ['skills', 'i-have-adhd']];

function sair(texto) {
  console.error(texto);
  process.exit(1);
}

const opcoes = process.argv.slice(2);
if (opcoes.some((o) => o !== '--remover')) sair(`Opcao desconhecida: ${opcoes.join(' ')}`);
if (Number(process.versions.node.split('.')[0]) < 18) sair('Precisa do Node.js 18 ou mais novo.');

const ler = (arquivo) => (existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : '');

let dados;
try {
  dados = JSON.parse(ler(config).trim() || '{}');
} catch {
  sair(`${config} nao e um JSON valido. Nada foi alterado; corrija e rode de novo.`);
}

function salvar(arquivo, texto) {
  if (ler(arquivo) === texto) return;
  // A copia e do estado antes do pacotao: uma atualizacao nao passa por cima dela.
  const copia = `${arquivo}.antes-do-pacotao`;
  if (existsSync(arquivo) && !existsSync(copia)) copyFileSync(arquivo, copia);
  writeFileSync(arquivo, texto);
}

// Tira so a nossa trava; os outros hooks ficam como estao.
function semTrava(original) {
  const { hooks = {}, ...resto } = original;
  const novos = { ...hooks };
  for (const [evento, { args }] of Object.entries(HOOKS)) {
    if (!hooks[evento]) continue;
    novos[evento] = hooks[evento]
      .map((g) => ({ ...g, hooks: (g.hooks ?? []).filter((h) => !h.args?.includes(args[0])) }))
      .filter((g) => g.hooks.length);
    if (!novos[evento].length) delete novos[evento];
  }
  return Object.keys(novos).length ? { ...resto, hooks: novos } : resto;
}

const semImporta = ler(memoria).split(/\r?\n/).filter((l) => l.trim() !== IMPORTA).join('\n').trim();
const json = (d) => JSON.stringify(d, null, 2) + '\n';

if (opcoes.includes('--remover')) {
  if (existsSync(config)) salvar(config, json(semTrava(dados)));
  if (existsSync(memoria)) salvar(memoria, semImporta ? `${semImporta}\n` : '');
  if (ler(travas) === ler(join(aqui, 'TRAVAS.md'))) rmSync(travas, { force: true });
  rmSync(pasta, { recursive: true, force: true });
  for (const extra of EXTRAS) rmSync(join(claude, ...extra), { recursive: true, force: true });
  console.log('Pacotao removido. O resto da sua configuracao ficou como estava.');
} else {
  // Nao passa por cima de um agente ou skill de mesmo nome que nao veio daqui.
  if (!existsSync(pasta)) {
    const conflito = EXTRAS.map((e) => join(claude, ...e)).find((p) => existsSync(p));
    if (conflito) sair(`${conflito} ja existe. Nada foi alterado; renomeie e rode de novo.`);
  }
  mkdirSync(pasta, { recursive: true });
  for (const nome of ['trava.mjs', 'juiz.mjs', 'verificar.mjs', 'regras.mjs', 'lembrar.mjs', 'porteiro.mjs']) copyFileSync(join(aqui, 'hooks', nome), join(pasta, nome));
  copyFileSync(join(aqui, 'CLAUDE.md'), join(pasta, 'CLAUDE.md'));
  if (!existsSync(travas)) copyFileSync(join(aqui, 'TRAVAS.md'), travas);
  for (const extra of EXTRAS) cpSync(join(aqui, ...extra), join(claude, ...extra), { recursive: true });

  const novo = semTrava(dados);
  novo.hooks ??= {};
  for (const [evento, dadosHook] of Object.entries(HOOKS)) {
    (novo.hooks[evento] ??= []).push({ hooks: [{ type: 'command', command: 'node', ...dadosHook }] });
  }
  salvar(config, json(novo));
  salvar(memoria, `${semImporta ? `${semImporta}\n\n` : ''}${IMPORTA}\n`);
  console.log(`Pronto: pacotao instalado em ${claude}. Abra uma conversa nova no Claude Code para valer.`);
}
