// Trava do Claude Code (evento Stop). Toda vez que o Claude quer encerrar:
//   1. se ele mexeu no projeto, roda os testes; se falharem, manda corrigir;
//   2. se a resposta nao diz "Conferido:", manda se revisar (uma vez por mensagem);
//   3. um segundo Claude julga a revisao e as regras do TRAVAS.md; se reprovar, manda refazer.
// Outro sistema pode chamar esta trava com {"pedido", "acoes", "last_assistant_message"} na entrada.
// Um erro da propria trava nunca prende a conversa, mas sempre aparece para a pessoa.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cortar, julgar } from './juiz.mjs';
import { regras } from './regras.mjs';
import { verificar } from './verificar.mjs';

const MAX_TESTES = 3;
const MAX_JUIZ = 2;
const MEXEM = ['Bash', 'Edit', 'Write', 'NotebookEdit'];
const REVISAO = `Antes de encerrar, faca a autocobranca:
1. Releia o pedido do dono. A entrega resolve tudo o que foi pedido? Procure erros e casos esquecidos.
2. Prove: teste ou confira na fonte o que ainda nao foi testado.
3. Corrija o que estiver fraco.
Depois entregue a resposta final completa, com o porque da escolha, se houve escolha, e uma linha "Conferido: " dizendo o que foi testado ou conferido, o resultado e o ponto mais fraco. Em conversa simples, basta uma linha curta. Se nao deu para testar, escreva "Nao conferido: " e o motivo. Nunca diga que testou o que nao testou.`;

const textoDe = (conteudo) =>
  typeof conteudo === 'string' ? conteudo : (conteudo ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');

// Separa o que aconteceu desde a ultima mensagem da pessoa.
function lerTurno(arquivo) {
  const turno = { antes: [], pedido: [], acoes: [], usadas: [] };
  if (!arquivo || !existsSync(arquivo)) return turno;
  let falas = [];
  for (const linha of readFileSync(arquivo, 'utf8').split('\n')) {
    let item;
    try {
      item = JSON.parse(linha);
    } catch {
      continue;
    }
    if (item.isSidechain) continue;
    const conteudo = item.message?.content;
    const partes = Array.isArray(conteudo) ? conteudo : [];
    if (item.type === 'attachment' && item.attachment?.type === 'queued_command' && item.attachment.origin?.kind !== 'task-notification') {
      turno.pedido.push(textoDe(item.attachment.prompt)); // mensagem mandada no meio do trabalho
    } else if (item.type === 'user' && partes.some((c) => c.type === 'tool_result')) {
      for (const c of partes.filter((p) => p.type === 'tool_result')) {
        turno.acoes.push(`RESULTADO${c.is_error ? ' (erro)' : ''}: ${cortar(textoDe(c.content), 3000)}`);
      }
    } else if (item.type === 'user' && !item.isMeta && !textoDe(conteudo).startsWith('<task-notification>')) {
      falas.push(...turno.pedido.map((t) => `DONO: ${t}`));
      falas = falas.slice(-6);
      Object.assign(turno, { antes: falas, pedido: [textoDe(conteudo)], acoes: [], usadas: [] });
      falas = [...falas];
    } else if (item.type === 'assistant') {
      for (const c of partes) {
        if (c.type === 'text') falas.push(`CLAUDE: ${c.text}`);
        if (c.type !== 'tool_use') continue;
        turno.usadas.push(c.name);
        turno.acoes.push(`ACAO ${c.name}: ${cortar(JSON.stringify(c.input ?? {}), 3000)}`);
      }
    }
  }
  return turno;
}

const responder = (dados) => console.log(JSON.stringify(dados));

function principal() {
  const entrada = JSON.parse(readFileSync(0, 'utf8'));
  // Ainda ha agente trabalhando: o fim de verdade vem depois.
  if (entrada.background_tasks?.some((t) => ['subagent', 'workflow'].includes(t.type))) return;

  const continuando = entrada.stop_hook_active === true;
  const turno = entrada.pedido
    ? { antes: [], pedido: [String(entrada.pedido)], acoes: (entrada.acoes ?? []).map(String), usadas: entrada.acoes?.length ? ['Bash'] : [] }
    : lerTurno(entrada.transcript_path);
  const arquivo = join(tmpdir(), `trava-${String(entrada.session_id).replace(/[^\w-]/g, '')}.json`);
  if (!continuando) rmSync(arquivo, { force: true });
  const conta = existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, 'utf8')) : { testes: 0, juiz: 0 };
  const devolver = (qual, reason) => {
    conta[qual] += 1;
    writeFileSync(arquivo, JSON.stringify(conta));
    responder({ decision: 'block', reason });
  };

  if (turno.usadas.some((n) => MEXEM.includes(n))) {
    const { falhas } = verificar(process.env.CLAUDE_PROJECT_DIR || entrada.cwd);
    if (falhas.length) {
      if (conta.testes >= MAX_TESTES) {
        responder({ systemMessage: `ATENCAO: os testes continuam falhando depois de ${MAX_TESTES} tentativas (${falhas.map((f) => f.comando).join(', ')}).` });
        return;
      }
      const detalhe = falhas.map((f) => `$ ${f.comando}\n${f.saida.slice(-3000)}`).join('\n\n');
      devolver('testes', `Os testes do projeto falharam (tentativa ${conta.testes + 1} de ${MAX_TESTES}). Corrija a causa; nao apague nem pule teste. Se nao conseguir, diga ao dono o que falhou.\n\n${detalhe}`);
      return;
    }
  }

  const resposta = String(entrada.last_assistant_message ?? '');
  if (!continuando && !/conferido\W{0,4}:/i.test(resposta)) {
    responder({ decision: 'block', reason: REVISAO });
    return;
  }

  let veredito;
  try {
    veredito = julgar({ ...turno, resposta, regras: regras(process.env.CLAUDE_PROJECT_DIR || entrada.cwd) });
  } catch (erro) {
    responder({ systemMessage: `Juiz: NAO avaliou esta resposta (${erro.message}).` });
    return;
  }
  if (veredito.aprovado) {
    responder({ systemMessage: `Juiz: aprovada. ${veredito.motivo}` });
  } else if (conta.juiz >= MAX_JUIZ) {
    responder({ systemMessage: `ATENCAO, juiz: REPROVADA mesmo depois de ${MAX_JUIZ} correcoes. ${veredito.motivo}` });
  } else {
    const lista = (veredito.problemas.length ? veredito.problemas : [veredito.motivo]).map((p) => `- ${p}`).join('\n');
    devolver('juiz', `Um revisor independente reprovou a resposta (correcao ${conta.juiz + 1} de ${MAX_JUIZ}):\n${lista}\n\nConfira cada ponto. Corrija de verdade o que proceder, fazendo o trabalho que faltou, e nao so mudando o texto. Se um ponto estiver errado, explique por que, com prova. Depois entregue a resposta final completa, com a linha "Conferido: ".`);
  }
}

if (!process.env.PACOTAO_JUIZ) {
  try {
    principal();
  } catch (erro) {
    responder({ systemMessage: `A trava do pacotao deu erro e nao verificou nada: ${erro.message}` });
  }
}
