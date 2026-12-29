// Evento UserPromptSubmit: a cada mensagem, relembra as regras do dono ao Claude
// e avisa quando o trabalho anterior foi interrompido no meio.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { arquivos, regras } from './regras.mjs';

const CORTE = '[Request interrupted by user';

function foiInterrompido(arquivo, atual) {
  if (!arquivo || !existsSync(arquivo)) return false;
  for (const linha of readFileSync(arquivo, 'utf8').trimEnd().split('\n').reverse()) {
    let item;
    try {
      item = JSON.parse(linha);
    } catch {
      continue;
    }
    if (item.isSidechain || item.isMeta) continue;
    if (item.type === 'assistant') return false;
    if (item.type !== 'user') continue;
    const c = item.message?.content;
    const texto = typeof c === 'string' ? c : (c ?? []).filter((p) => p.type === 'text').map((p) => p.text).join('\n');
    if (texto.startsWith(CORTE)) return true;
    if (texto !== atual) return false; // a mensagem atual pode ja estar gravada
  }
  return false;
}

if (!process.env.PACOTAO_JUIZ) {
  try {
    const entrada = JSON.parse(readFileSync(0, 'utf8'));
    const projeto = process.env.CLAUDE_PROJECT_DIR || entrada.cwd;
    const lista = regras(projeto);
    const partes = [];
    if (lista.length) partes.push(`Regras do dono, cobradas pela trava em toda resposta:\n${lista.map((r) => `- ${r}`).join('\n')}\nRegra nova entra em: ${arquivos(projeto).map((a) => `${a} (${a.startsWith(realpathSync(projeto)) ? 'so neste projeto' : 'todos os projetos deste computador'})`).join(' ou ')}`);
    if (foiInterrompido(entrada.transcript_path, entrada.prompt)) {
      partes.push('O trabalho anterior foi interrompido no meio, e pode ter sido sem querer. Se a mensagem do dono nao disser claramente para parar nem para continuar, diga o que ficou pela metade e pergunte se continua.');
    }
    if (partes.length) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: partes.join('\n\n') } }));
  } catch (erro) {
    console.log(JSON.stringify({ systemMessage: `As regras do dono NAO foram relembradas nesta mensagem: ${erro.message}` }));
  }
}
