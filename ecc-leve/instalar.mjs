// Instala o "ECC leve": biblioteca + indice + skill de busca, sem o plugin.
//   node instalar.mjs            instala ou atualiza
//   node instalar.mjs --hooks    idem, e liga os 3 hooks opcionais
//   node instalar.mjs --remover  tira os hooks e a skill (nao apaga a biblioteca)
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSAO = 'v2.2.3';
const COMMIT = 'c05b2d6614f62f6db0047669aa4eefb223d478f9';
const URL_ECC = 'https://github.com/affaan-m/ECC.git';

const aqui = dirname(fileURLToPath(import.meta.url));
const biblioteca = join(homedir(), '.ecc-library');
const claude = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
const pastaSkill = join(claude, 'skills', 'ecc-library');
const pastaHooks = join(claude, 'ecc-hooks');
const config = join(claude, 'settings.json');
const barra = (p) => p.replaceAll('\\', '/');

const opcoes = process.argv.slice(2);
const invalida = opcoes.find((o) => !['--hooks', '--remover'].includes(o));
if (invalida) sair(`Opcao desconhecida: ${invalida}`);

function sair(texto) {
  console.error(texto);
  process.exit(1);
}

function git(...args) {
  const r = spawnSync('git', args, { encoding: 'utf8' });
  if (r.error) sair('Nao encontrei o git. Instale o git e rode de novo.');
  return r;
}

function lerConfig() {
  if (!existsSync(config)) return {};
  try {
    return JSON.parse(readFileSync(config, 'utf8'));
  } catch {
    return sair(`${config} nao e um JSON valido. Nada foi alterado nele; corrija e rode de novo.`);
  }
}

function salvarConfig(dados) {
  mkdirSync(claude, { recursive: true });
  if (existsSync(config)) copyFileSync(config, `${config}.antes-do-ecc-leve`);
  writeFileSync(config, JSON.stringify(dados, null, 2) + '\n');
}

// Remove so as entradas deste kit; as outras ficam como estao.
function semNossosHooks(dados) {
  const hooks = {};
  for (const [evento, grupos] of Object.entries(dados.hooks ?? {})) {
    const resto = grupos
      .map((g) => ({ ...g, hooks: (g.hooks ?? []).filter((h) => !String(h.command ?? '').includes('ecc-hook.mjs')) }))
      .filter((g) => g.hooks.length);
    if (resto.length) hooks[evento] = resto;
  }
  const { hooks: _, ...outros } = dados;
  return Object.keys(hooks).length ? { ...outros, hooks } : outros;
}

function baixar() {
  if (existsSync(biblioteca)) {
    const atual = git('-C', biblioteca, 'rev-parse', 'HEAD').stdout.trim();
    if (atual !== COMMIT) sair(`${biblioteca} ja existe com outra versao. Renomeie ou apague essa pasta e rode de novo.`);
    return;
  }
  console.log(`Baixando o ECC ${VERSAO}...`);
  const r = git('clone', '--quiet', '--depth', '1', '--branch', VERSAO, URL_ECC, biblioteca);
  if (r.status !== 0) sair(`Falha ao baixar o ECC:\n${r.stderr}`);
  if (git('-C', biblioteca, 'rev-parse', 'HEAD').stdout.trim() !== COMMIT) {
    rmSync(biblioteca, { recursive: true, force: true });
    sair(`A versao ${VERSAO} do ECC mudou desde que foi revisada. Instalacao cancelada.`);
  }
}

function descricao(arquivo) {
  const cabecalho = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(arquivo, 'utf8'))?.[1] ?? '';
  const linhas = cabecalho.split(/\r?\n/);
  const i = linhas.findIndex((l) => l.startsWith('description:'));
  if (i < 0) return '';
  const partes = [linhas[i].slice('description:'.length).trim().replace(/^[>|][+-]?$/, '')];
  for (let j = i + 1; j < linhas.length && /^\s+\S/.test(linhas[j]); j++) partes.push(linhas[j].trim());
  const texto = partes.join(' ').trim();
  const aspas = /^(["'])([\s\S]*)\1$/.exec(texto);
  const limpo = !aspas ? texto : aspas[1] === '"' ? aspas[2].replace(/\\(["\\])/g, '$1') : aspas[2].replaceAll("''", "'");
  return limpo.replace(/\s+/g, ' ');
}

function indexar() {
  const md = (pasta) => readdirSync(join(biblioteca, pasta)).filter((f) => f.endsWith('.md')).sort()
    .map((f) => [f.slice(0, -3), join(biblioteca, pasta, f)]);
  const tipos = {
    skill: readdirSync(join(biblioteca, 'skills')).sort()
      .map((n) => [n, join(biblioteca, 'skills', n, 'SKILL.md')]).filter(([, f]) => existsSync(f)),
    command: md('commands'),
    agent: md('agents'),
  };
  const linhas = Object.entries(tipos).flatMap(([tipo, itens]) =>
    itens.map(([nome, arquivo]) => [tipo, nome, descricao(arquivo), barra(arquivo)].join('\t')));
  writeFileSync(join(biblioteca, 'INDEX.tsv'), linhas.join('\n') + '\n');
  writeFileSync(join(biblioteca, 'NAMES.txt'),
    Object.entries(tipos).map(([tipo, itens]) => `${tipo}s: ${itens.map(([n]) => n).join(', ')}`).join('\n') + '\n');
  return linhas.length;
}

const dados = lerConfig();

if (opcoes.includes('--remover')) {
  if (JSON.stringify(dados).includes('ecc-hook.mjs')) salvarConfig(semNossosHooks(dados));
  rmSync(pastaHooks, { recursive: true, force: true });
  rmSync(pastaSkill, { recursive: true, force: true });
  console.log(`Removido. A biblioteca continua em ${biblioteca}; apague a pasta se nao quiser mais.`);
  process.exit(0);
}

baixar();
const total = indexar();
mkdirSync(pastaSkill, { recursive: true });
copyFileSync(join(aqui, 'skill', 'SKILL.md'), join(pastaSkill, 'SKILL.md'));
console.log(`Pronto: ${total} guias no indice e a skill ecc-library instalada.`);

if (opcoes.includes('--hooks')) {
  mkdirSync(pastaHooks, { recursive: true });
  copyFileSync(join(aqui, 'ecc-hook.mjs'), join(pastaHooks, 'ecc-hook.mjs'));
  const comando = `node "${barra(join(pastaHooks, 'ecc-hook.mjs'))}"`;
  const novo = semNossosHooks(dados);
  novo.hooks ??= {};
  (novo.hooks.PreToolUse ??= []).push({ matcher: 'Bash', hooks: [{ type: 'command', command: `${comando} commit`, timeout: 120 }] });
  (novo.hooks.Stop ??= []).push({ hooks: [{ type: 'command', command: `${comando} fim`, timeout: 60 }] });
  salvarConfig(novo);
  console.log('Os 3 hooks foram ligados.');
}

if (Object.entries(dados.enabledPlugins ?? {}).some(([nome, ligado]) => ligado && nome.startsWith('ecc@'))) {
  console.log('Atencao: o plugin completo do ECC esta ligado. Desligue em /plugin, senao voce paga os tokens dele tambem.');
}
console.log('Abra uma conversa nova no Claude Code para valer.');
