// Instala o pacotao no computador, valendo para todos os projetos do Claude Code.
//   node instalar.mjs            instala ou atualiza
//   node instalar.mjs --sem-ecc  idem, sem baixar nada: fica sem a biblioteca ECC (cerca de 100 MB) e sem a content-principles
//   node instalar.mjs --remover  tira tudo o que este instalador colocou
// Mantem o que ja existe em ~/.claude e guarda copia dos arquivos que altera.
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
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
const ANTIGOS = ['agents/conferente.md', 'skills/i-have-adhd']; // vinham antes de existir a lista
const EXTRAS = [...ANTIGOS, 'skills/grill-me', 'skills/impeccable', 'skills/whatsapp-clientes'];
const lista = join(pasta, 'instalados.json'); // o que foi colocado por este instalador
const ECC = 'skills/ecc-library';
const BIBLIOTECA = '.ecc-library'; // na lista so quando foi baixada por aqui
const pastaEcc = join(homedir(), BIBLIOTECA);
// O autor nao declara licenca: em vez de copiar para ca, baixamos dele, sempre na mesma versao.
const ROTEIRO = 'skills/content-principles';
const ROTEIRO_URL = 'https://github.com/aiwithremy/content-principles';
const ROTEIRO_VERSAO = '18f96703c98763b9c3bd647a46f2e031bda4a29d';
function baixarRoteiro() {
  const tmp = mkdtempSync(join(tmpdir(), 'pacotao-'));
  const git = (...a) => spawnSync('git', ['-C', tmp, ...a], { stdio: 'ignore', timeout: 60000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).status === 0;
  const ok = git('init', '-q') && git('fetch', '-q', '--depth', '1', ROTEIRO_URL, ROTEIRO_VERSAO) && git('checkout', '-q', 'FETCH_HEAD', '--', 'content-principles/SKILL.md');
  if (ok) {
    mkdirSync(join(claude, ROTEIRO), { recursive: true });
    copyFileSync(join(tmp, 'content-principles', 'SKILL.md'), join(claude, ROTEIRO, 'SKILL.md'));
  }
  rmSync(tmp, { recursive: true, force: true });
  return ok;
}
const instalarEcc = (...args) => spawnSync(process.execPath, [join(aqui, '..', 'ecc-leve', 'instalar.mjs'), ...args], { stdio: 'inherit' }).status === 0;

function sair(texto) {
  console.error(texto);
  process.exit(1);
}

const opcoes = process.argv.slice(2);
if (opcoes.some((o) => !['--remover', '--sem-ecc'].includes(o))) sair(`Opcao desconhecida: ${opcoes.join(' ')}`);
if (Number(process.versions.node.split('.')[0]) < 18) sair('Precisa do Node.js 18 ou mais novo.');

const ler = (arquivo) => (existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : '');

const nossos = existsSync(lista) ? JSON.parse(ler(lista)) : existsSync(pasta) ? ANTIGOS : [];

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
  const limpo = semTrava(dados);
  if (existsSync(config)) writeFileSync(config, json(limpo));
  if (existsSync(memoria)) writeFileSync(memoria, semImporta ? `${semImporta}\n` : '');
  // Apaga o que so existia por causa do pacotao. A copia de antes fica se ainda for diferente do arquivo atual.
  if (!semImporta && !existsSync(`${memoria}.antes-do-pacotao`)) rmSync(memoria, { force: true });
  if (!Object.keys(limpo).length && !existsSync(`${config}.antes-do-pacotao`)) rmSync(config, { force: true });
  const igual = (a, b) => a.trim().replace(/\r/g, '') === b.trim();
  if (igual(ler(`${memoria}.antes-do-pacotao`), ler(memoria))) rmSync(`${memoria}.antes-do-pacotao`, { force: true });
  try {
    if (JSON.stringify(JSON.parse(ler(`${config}.antes-do-pacotao`))) === JSON.stringify(limpo)) rmSync(`${config}.antes-do-pacotao`);
  } catch {
    // sem copia, ou copia ilegivel: deixa como esta
  }
  if (ler(travas) === ler(join(aqui, 'TRAVAS.md'))) rmSync(travas, { force: true });
  if (nossos.includes(ECC)) instalarEcc('--remover');
  if (nossos.includes(BIBLIOTECA)) rmSync(pastaEcc, { recursive: true, force: true });
  for (const extra of nossos.filter((n) => [...EXTRAS, ROTEIRO].includes(n))) rmSync(join(claude, extra), { recursive: true, force: true });
  rmSync(pasta, { recursive: true, force: true });
  for (const p of ['agents', 'skills']) if (existsSync(join(claude, p)) && !readdirSync(join(claude, p)).length) rmdirSync(join(claude, p));
  console.log('Pacotao removido. O resto da sua configuracao ficou como estava.');
} else {
  // Nao passa por cima de um agente ou skill de mesmo nome que nao veio daqui.
  const alheio = (e) => !nossos.includes(e) && existsSync(join(claude, e));
  const conflito = ANTIGOS.find(alheio);
  if (conflito) sair(`${join(claude, conflito)} ja existe. Nada foi alterado; renomeie e rode de novo.`);
  const instalar = EXTRAS.filter((e) => !alheio(e));
  const eccAlheio = alheio(ECC);
  const roteiroAlheio = alheio(ROTEIRO);
  mkdirSync(pasta, { recursive: true });
  for (const nome of ['trava.mjs', 'juiz.mjs', 'verificar.mjs', 'regras.mjs', 'lembrar.mjs', 'porteiro.mjs']) copyFileSync(join(aqui, 'hooks', nome), join(pasta, nome));
  copyFileSync(join(aqui, 'CLAUDE.md'), join(pasta, 'CLAUDE.md'));
  if (!existsSync(travas)) copyFileSync(join(aqui, 'TRAVAS.md'), travas);
  for (const extra of instalar) cpSync(join(aqui, extra), join(claude, extra), { recursive: true });
  const postos = new Set([...instalar, ...[ECC, BIBLIOTECA, ROTEIRO].filter((n) => nossos.includes(n))]);
  const anotar = (...n) => writeFileSync(lista, json([...n.reduce((s, x) => s.add(x), postos)]));
  anotar();

  const novo = semTrava(dados);
  novo.hooks ??= {};
  for (const [evento, dadosHook] of Object.entries(HOOKS)) {
    (novo.hooks[evento] ??= []).push({ hooks: [{ type: 'command', command: 'node', ...dadosHook }] });
  }
  salvar(config, json(novo));
  salvar(memoria, `${semImporta ? `${semImporta}\n\n` : ''}${IMPORTA}\n`);
  for (const extra of EXTRAS.filter((e) => !instalar.includes(e))) console.log(`Mantive a sua ${extra}, que ja existia.`);
  if (roteiroAlheio) console.log('Mantive a sua skills/content-principles, que ja existia.');
  else if (!opcoes.includes('--sem-ecc')) {
    if (baixarRoteiro()) anotar(ROTEIRO);
    else console.log('ATENCAO: a content-principles (roteiro de video) nao foi baixada. O resto continua; para tentar de novo, rode este comando outra vez.');
  }
  if (eccAlheio) {
    console.log('Mantive a sua biblioteca ECC, que ja existia.');
  } else if (!opcoes.includes('--sem-ecc')) {
    const baixou = nossos.includes(BIBLIOTECA) || !existsSync(pastaEcc);
    if (instalarEcc()) anotar(ECC, ...(baixou ? [BIBLIOTECA] : []));
    else console.log('ATENCAO: a biblioteca ECC nao foi instalada. O resto esta pronto; para tentar de novo, rode este comando outra vez.');
  }
  console.log(`Pronto: pacotao instalado em ${claude}. Abra uma conversa nova no Claude Code para valer.`);
}
