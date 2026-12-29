// Evento PreToolUse: antes de apagar, enviar, publicar ou pagar, exige o ok do dono na tela.
// Reconhece os casos comuns pelo nome da ferramenta ou do comando; nao pega todos.
import { readFileSync } from 'node:fs';

const LEITURA = /^(get|list|read|search|query|find|preview|estimate|download|describe)$/;
const ACAO = /^(send|reply|forward|publish|delete|trash|remove|archive|pay|payment|purchase|buy|refund|share|post|mutation)$/;
const COMANDOS = [
  [/\bgit\s+push\b.*(\s-f\b|--force|--delete|\s:\S)/, 'reescreve ou apaga no GitHub'],
  [/\bgit\s+(reset\s+--hard|clean\s+-\w*f|branch\s+-D)/, 'descarta trabalho'],
  [/\b(npm|pnpm|yarn)\s+publish\b|\bgh\s+(pr\s+merge|release\s+create|repo\s+(create|delete))\b/, 'publica ou apaga'],
  [/\b(vercel|netlify|wrangler|firebase|fly)\b.*(--prod\b|\bdeploy\b)/, 'publica um site'],
  [/\b(sendmail|mailx?|mutt)\s+\S*@?/, 'envia e-mail'],
  [/\bfind\b.*\s-delete\b|\bRemove-Item\b|\b(del|rd)\s+\/[sq]\b|\bshred\b/i, 'apaga arquivos'],
  [/\bgh\s+api\b.*(-X|--method)[= ]?\s*DELETE\b/i, 'apaga no GitHub'],
];

// Apagar so dentro da pasta temporaria do sistema nao precisa de ok.
const apaga = (comando) =>
  [...comando.matchAll(/(?:^|[\s;&|(])(?:rm|rmdir|unlink)\s+([^;&|\n)]*)/g)].some(([, resto]) => {
    const alvos = resto.split(/\s+/).filter((a) => a && !a.startsWith('-') && !/^\d?>/.test(a));
    return alvos.some((a) => !/^["']?\/tmp\/[^$]+$/.test(a) || a.includes('..'));
  });

export function motivo(nome, dados = {}) {
  if (nome === 'Bash' || nome === 'PowerShell') {
    const comando = String(dados.command ?? '');
    return apaga(comando) ? 'apaga arquivos' : COMANDOS.find(([padrao]) => padrao.test(comando))?.[1];
  }
  if (!nome?.startsWith('mcp__')) return undefined;
  const palavras = nome.split('__').pop().toLowerCase().split(/[-_]/);
  return !LEITURA.test(palavras[0]) && palavras.some((p) => ACAO.test(p)) ? 'envia, publica, paga ou apaga' : undefined;
}

if (process.argv[1]?.endsWith('porteiro.mjs') && !process.env.PACOTAO_JUIZ) {
  const perguntar = (texto) => console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: texto } }));
  try {
    const entrada = JSON.parse(readFileSync(0, 'utf8'));
    const m = motivo(entrada.tool_name, entrada.tool_input);
    if (m) perguntar(`Trava do dono: esta acao ${m}. So com o seu ok.`);
  } catch (erro) {
    perguntar(`A trava nao conseguiu conferir esta acao (${erro.message}). Olhe antes de aprovar.`);
  }
}
