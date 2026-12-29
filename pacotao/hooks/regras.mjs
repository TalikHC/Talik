// Le as regras do dono: o TRAVAS.md que fica ao lado da pasta desta trava e o da raiz do projeto.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PRINCIPAL = fileURLToPath(new URL('../TRAVAS.md', import.meta.url));

export function arquivos(projeto) {
  const achados = [PRINCIPAL, projeto && join(projeto, 'TRAVAS.md')].filter((a) => a && existsSync(a)).map((a) => realpathSync(a));
  return [...new Set(achados)];
}

export function regras(projeto) {
  const linhas = arquivos(projeto).flatMap((a) => readFileSync(a, 'utf8').split(/\r?\n/));
  return [...new Set(linhas.filter((l) => /^\s*[-*] \S/.test(l)).map((l) => l.trim().slice(2)))];
}
