// Trava do Claude Code (evento Stop). Quando o Claude quer encerrar:
//   1. se ele mexeu no projeto, roda os testes; se falharem, manda corrigir;
//   2. se o trabalho foi grande e a resposta nao diz "Conferido:", manda se revisar (uma vez).
// Um erro da propria trava nunca prende a conversa.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verificar } from './verificar.mjs';

const MAX_TENTATIVAS = 3;
const EDITORES = ['Edit', 'Write', 'NotebookEdit'];
const REVISAO = `Antes de encerrar, faca a autocobranca:
1. Releia o pedido do dono. A entrega resolve tudo o que foi pedido? Procure erros e casos esquecidos.
2. Prove: teste ou confira na fonte o que ainda nao foi testado.
3. Corrija o que estiver fraco.
Depois entregue a resposta final completa, com o porque da escolha e uma linha "Conferido: " dizendo o que foi testado, o resultado e o ponto mais fraco. Se nao deu para testar, escreva "Nao conferido: " e o motivo. Nunca diga que testou o que nao testou.`;

// Ferramentas usadas desde a ultima mensagem da pessoa.
function ferramentasDoTurno(arquivo) {
  if (!arquivo || !existsSync(arquivo)) return [];
  let usadas = [];
  for (const linha of readFileSync(arquivo, 'utf8').split('\n')) {
    let item;
    try {
      item = JSON.parse(linha);
    } catch {
      continue;
    }
    if (item.isSidechain) continue;
    const conteudo = item.message?.content;
    if (item.type === 'user' && !item.isMeta) {
      const daPessoa = typeof conteudo === 'string' || (Array.isArray(conteudo) && !conteudo.some((c) => c.type === 'tool_result'));
      if (daPessoa) usadas = [];
    } else if (item.type === 'assistant' && Array.isArray(conteudo)) {
      usadas.push(...conteudo.filter((c) => c.type === 'tool_use').map((c) => c.name));
    }
  }
  return usadas;
}

const responder = (dados) => console.log(JSON.stringify(dados));

function principal() {
  const entrada = JSON.parse(readFileSync(0, 'utf8'));
  // Ainda ha agente trabalhando: o fim de verdade vem depois.
  if (entrada.background_tasks?.some((t) => ['subagent', 'workflow'].includes(t.type))) return;

  const continuando = entrada.stop_hook_active === true;
  const usadas = ferramentasDoTurno(entrada.transcript_path);
  const contador = join(tmpdir(), `trava-${String(entrada.session_id).replace(/[^\w-]/g, '')}`);
  if (!continuando) rmSync(contador, { force: true });

  if (continuando || usadas.some((n) => n === 'Bash' || EDITORES.includes(n))) {
    const { falhas } = verificar(process.env.CLAUDE_PROJECT_DIR || entrada.cwd);
    if (falhas.length) {
      const tentativa = (existsSync(contador) ? Number(readFileSync(contador, 'utf8')) : 0) + 1;
      if (tentativa > MAX_TENTATIVAS) {
        responder({ systemMessage: `ATENCAO: os testes continuam falhando depois de ${MAX_TENTATIVAS} tentativas (${falhas.map((f) => f.comando).join(', ')}).` });
        return;
      }
      writeFileSync(contador, String(tentativa));
      const detalhe = falhas.map((f) => `$ ${f.comando}\n${f.saida.slice(-3000)}`).join('\n\n');
      responder({ decision: 'block', reason: `Os testes do projeto falharam (tentativa ${tentativa} de ${MAX_TENTATIVAS}). Corrija a causa; nao apague nem pule teste. Se nao conseguir, diga ao dono o que falhou.\n\n${detalhe}` });
      return;
    }
  }

  const resposta = String(entrada.last_assistant_message ?? '');
  const grande = usadas.some((n) => EDITORES.includes(n)) || usadas.length >= 5 || resposta.length > 1500;
  if (!continuando && grande && !/conferido\W{0,4}:/i.test(resposta)) responder({ decision: 'block', reason: REVISAO });
}

try {
  principal();
} catch (erro) {
  responder({ systemMessage: `A trava do pacotao deu erro e nao verificou nada: ${erro.message}` });
}
