// Instala o pacotao no computador, valendo para todos os projetos do Claude Code.
//   node instalar.mjs            instala ou atualiza
//   node instalar.mjs --sem-ecc  idem, sem baixar a biblioteca ECC (cerca de 100 MB)
//   node instalar.mjs --remover  tira tudo o que este instalador colocou
// Mantem o que ja existe em ~/.claude e guarda copia dos arquivos que altera.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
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
const ANTIGOS = ['agents/conferente.md', 'skills/i-have-adhd']; // vinham antes de existir a lista
const EXTRAS = [...ANTIGOS, 'skills/grill-me', 'skills/impeccable'];
const lista = join(pasta, 'instalados.json'); // o que foi colocado por este instalador
const ECC = 'skills/ecc-library';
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
  if (existsSync(config)) salvar(config, json(semTrava(dados)));
  if (existsSync(memoria)) salvar(memoria, semImporta ? `${semImporta}\n` : '');
  if (ler(travas) === ler(join(aqui, 'TRAVAS.md'))) rmSync(travas, { force: true });
  if (nossos.includes(ECC)) instalarEcc('--remover');
  for (const extra of nossos.filter((n) => EXTRAS.includes(n))) rmSync(join(claude, extra), { recursive: true, force: true });
  rmSync(pasta, { recursive: true, force: true });
  console.log('Pacotao removido. O resto da sua configuracao ficou como estava.');
} else {
  // Nao passa por cima de um agente ou skill de mesmo nome que nao veio daqui.
  const alheio = (e) => !nossos.includes(e) && existsSync(join(claude, e));
  const conflito = ANTIGOS.find(alheio);
  if (conflito) sair(`${join(claude, conflito)} ja existe. Nada foi alterado; renomeie e rode de novo.`);
  const instalar = EXTRAS.filter((e) => !alheio(e));
  const eccAlheio = alheio(ECC);
  mkdirSync(pasta, { recursive: true });
  for (const nome of ['trava.mjs', 'juiz.mjs', 'verificar.mjs', 'regras.mjs', 'lembrar.mjs', 'porteiro.mjs']) copyFileSync(join(aqui, 'hooks', nome), join(pasta, nome));
  copyFileSync(join(aqui, 'CLAUDE.md'), join(pasta, 'CLAUDE.md'));
  if (!existsSync(travas)) copyFileSync(join(aqui, 'TRAVAS.md'), travas);
  for (const extra of instalar) cpSync(join(aqui, extra), join(claude, extra), { recursive: true });
  writeFileSync(lista, json([...instalar, ...(nossos.includes(ECC) ? [ECC] : [])]));

  const novo = semTrava(dados);
  novo.hooks ??= {};
  for (const [evento, dadosHook] of Object.entries(HOOKS)) {
    (novo.hooks[evento] ??= []).push({ hooks: [{ type: 'command', command: 'node', ...dadosHook }] });
  }
  salvar(config, json(novo));
  salvar(memoria, `${semImporta ? `${semImporta}\n\n` : ''}${IMPORTA}\n`);
  for (const extra of EXTRAS.filter((e) => !instalar.includes(e))) console.log(`Mantive a sua ${extra}, que ja existia.`);
  if (eccAlheio) {
    console.log('Mantive a sua biblioteca ECC, que ja existia.');
  } else if (!opcoes.includes('--sem-ecc')) {
    if (instalarEcc()) writeFileSync(lista, json([...instalar, ECC]));
    else console.log('ATENCAO: a biblioteca ECC nao foi instalada. O resto esta pronto; para tentar de novo, rode este comando outra vez.');
  }
  console.log(`Pronto: pacotao instalado em ${claude}. Abra uma conversa nova no Claude Code para valer.`);
}
