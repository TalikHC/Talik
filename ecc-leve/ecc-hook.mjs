// Ponte entre o Claude Code e 3 hooks do ECC (https://github.com/affaan-m/ECC, licenca MIT).
// So devolve texto ao Claude quando bloqueia algo; fora isso, nao gasta tokens.
//   node ecc-hook.mjs commit   -> PreToolUse (Bash)
//   node ecc-hook.mjs fim      -> Stop
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const HOOKS = join(homedir(), '.ecc-library', 'scripts', 'hooks');
const bruto = readFileSync(0, 'utf8');
let entrada;
try {
  entrada = JSON.parse(bruto);
} catch {
  process.exit(0);
}

function rodar(script) {
  const arquivo = join(HOOKS, script);
  if (!existsSync(arquivo)) {
    process.stderr.write(`ecc-hook: ${arquivo} nao encontrado; verificacao pulada\n`);
    process.exit(1); // erro nao bloqueante: aparece para a pessoa, nao trava o trabalho
  }
  const cwd = entrada.cwd && existsSync(entrada.cwd) ? entrada.cwd : process.cwd();
  return spawnSync(process.execPath, [arquivo], { input: bruto, encoding: 'utf8', cwd, timeout: 60000 });
}

function bloquear(texto) {
  process.stderr.write(texto.trim().slice(0, 2000) + '\n');
  process.exit(2);
}

if (process.argv[2] === 'commit') {
  const comando = String(entrada.tool_input?.command ?? '');
  if (!/\bgit\b/.test(comando)) process.exit(0);

  const pular = rodar('block-no-verify.js');
  if (pular.status === 2) bloquear(pular.stderr);

  const commit = /\bgit\s+commit\b/.exec(comando);
  if (!commit) process.exit(0);

  // O hook do ECC le o que ja esta no "git add". Se o add vier no mesmo comando,
  // ele ainda nao rodou e a verificacao nao veria nada.
  const antes = comando.slice(0, commit.index);
  const depois = comando.slice(commit.index + commit[0].length);
  if (/\bgit\s+(add|stage)\b/.test(antes) || /^\s+(?:-\S+\s+)*?(?:-[a-zA-Z]*a[a-zA-Z]*|--all)(?=\s|$)/.test(depois)) {
    bloquear('Rode "git add" em um comando separado e depois "git commit" (sem -a), para a checagem de segredos ver os arquivos.');
  }

  const qualidade = rodar('pre-bash-commit-quality.js');
  if (qualidade.status === 2) bloquear(qualidade.stderr);
} else if (process.argv[2] === 'fim') {
  const arquivos = [...(rodar('check-console-log.js').stderr ?? '').matchAll(/console\.log found in (.+)/g)].map((m) => m[1]);
  // systemMessage aparece para a pessoa e nao entra na conversa do Claude.
  if (arquivos.length) console.log(JSON.stringify({ systemMessage: `Sobrou console.log em: ${arquivos.join(', ')}` }));
}
