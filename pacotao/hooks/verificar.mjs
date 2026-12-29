// Roda os testes do projeto. Usado pela trava (Stop) e pelo GitHub Actions.
//   node verificar.mjs [pasta]   sai com 1 se algo falhar
// Se existir .claude/verificar.txt, usa os comandos de la (um por linha, # comenta).
// Senao, procura testes de Node (package.json) e de Python (test_*.py).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const LIMITE_MS = 8 * 60 * 1000;

export function comandos(pasta) {
  const lista = join(pasta, '.claude', 'verificar.txt');
  if (existsSync(lista)) {
    return readFileSync(lista, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  }
  const achados = [];
  const pacote = join(pasta, 'package.json');
  if (existsSync(pacote)) {
    let teste;
    try {
      teste = JSON.parse(readFileSync(pacote, 'utf8')).scripts?.test;
    } catch {
      teste = 'package.json invalido'; // o npm test falha e mostra o erro
    }
    if (teste && !teste.includes('no test specified')) achados.push('npm test');
  }
  const temPython = [pasta, join(pasta, 'tests'), join(pasta, 'test')]
    .some((p) => existsSync(p) && readdirSync(p).some((f) => /^test_.*\.py$|_test\.py$/.test(f)));
  if (temPython) achados.push(`${process.platform === 'win32' ? 'python' : 'python3'} -m pytest -q`);
  return achados;
}

export function verificar(pasta) {
  const inicio = Date.now();
  const lista = comandos(pasta);
  const falhas = [];
  for (const comando of lista) {
    const r = spawnSync(comando, {
      cwd: pasta, shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, CI: '1' }, timeout: Math.max(1000, LIMITE_MS - (Date.now() - inicio)),
    });
    if (r.status !== 0) falhas.push({ comando, saida: `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `\n${r.error.message}` : ''}`.trim() });
  }
  return { lista, falhas };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { lista, falhas } = verificar(resolve(process.argv[2] ?? '.'));
  for (const f of falhas) console.error(`FALHOU: ${f.comando}\n${f.saida}\n`);
  if (!lista.length) console.log('::warning::Nenhum teste encontrado: esta verificacao nao protege nada ainda.');
  else console.log(`${lista.length - falhas.length} de ${lista.length} verificacoes passaram.`);
  process.exitCode = falhas.length ? 1 : 0;
}
