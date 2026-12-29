# Pacotão

O que passou nos nossos testes, pronto para levar a outro computador. Não tem dados de nenhuma empresa.

## O que tem

| Peça | O que faz | O que o teste mostrou |
|---|---|---|
| `CLAUDE.md`, memória | Anota decisões em `MEMORIA.md` e lê na conversa seguinte | 18 de 18 lembranças, em 3 rodadas |
| `CLAUDE.md`, pedido falado | Melhora sozinho o pedido e pergunta só o que falta, até 3 perguntas | Perguntou nos 2 pedidos grandes e foi direto nos 2 simples |
| `CLAUDE.md`, ficha | Lê `FICHA.md` antes de escrever sobre a empresa | Sem ficha, 7 a 8 erros. Com ficha, nenhum |
| `CLAUDE.md`, decisão | Analisa por três lados e refaz as contas | Nota 9,0, contra 8,0 da pergunta comum |
| `CLAUDE.md`, autocobrança | Relê o pedido, pesquisa, justifica, testa e refaz o que ficou fraco | Ver a trava, abaixo |
| `hooks/trava.mjs` | Não deixa o Claude encerrar com teste falhando, sem revisão ou com revisão mal feita | Com um Claude de verdade, em 2 rodadas: barrou um erro de conta, que ele corrigiu, e cobrou o "Conferido:" que faltava |
| `TRAVAS.md` | Suas regras, uma por linha. São relembradas em toda mensagem e cobradas pelo juiz em toda resposta | Ver "Suas regras viram trava", abaixo |
| `github/verificar.yml` | Roda os mesmos testes no GitHub a cada envio | Ligado neste repositório |
| `agents/conferente.md` | Um segundo Claude confere o texto | Rodou sozinho em 4 de 4 pedidos |
| `skills/i-have-adhd` | Resposta curta e direta. Liga com `/i-have-adhd` | Mais fácil de ler, mas esquece alguns avisos |
| `skills/grill-me` | Questiona seu plano antes de gastar. Peça "me questiona" | Aprovada. Só texto |
| `skills/impeccable` | Guia de design para site e tela | Aprovada. Só texto, sem o programa do autor. Em 2 rodadas de site: 8,1, contra 7,5 da UI UX Pro Max e 6,1 sem skill. Só ligou sozinha depois de virar regra no `TRAVAS.md`: 2 de 2 |
| `skills/whatsapp-clientes` | Mensagem para cliente: avaliação, indicação, chamar cliente antigo | Nota 8,3 contra 7,0 sem ela, com 2 empresas inventadas, já nesta versão com as nossas regras. Empatou com a ECC gastando menos da metade |
| `content-principles` (baixada do autor) | Roteiro de vídeo curto e legenda | Nota 8,0 contra 7,0 sem ela, com 2 empresas inventadas. Empatou com a ECC gastando um quarto |
| Biblioteca ECC (`../ecc-leve`) | Mais de 450 guias, consultados só quando precisa | Sem citar o nome: 0 de 2 no começo, 2 de 2 depois de virar regra no `TRAVAS.md` |

Tudo entra com o mesmo comando. As skills ligam sozinhas quando o pedido combina, menos a `i-have-adhd`. As duas novas (roteiro e WhatsApp) ligaram em 4 de 4 pedidos comuns, sem citar o nome.

O pacote inteiro foi testado junto 2 vezes, com uma empresa inventada: anotou, lembrou e conferiu nas duas.

## Instalar no computador (recomendado)

Vale para todos os projetos do Claude Code nesse computador. Precisa de Claude Code e Node.js 18 ou mais novo. Dentro desta pasta, rode:

```
node instalar.mjs
```

Depois confira, em uma conversa nova no terminal:

1. Digite `/context all`. Em "Memory files" tem que aparecer `pacotao/CLAUDE.md`.
2. Peça para criar um arquivo qualquer. A resposta tem que ter "Conferido:".

O passo 1 é importante: a instalação foi testada em uma máquina de nuvem, que não carrega regras pessoais. Lá só deu para ver a trava funcionando.

Ele baixa a biblioteca ECC do autor (cerca de 100 MB, precisa de Git e internet). Se falhar, o resto fica instalado e ele avisa. Também baixa a `content-principles`, porque o autor não declara licença e por isso ela não é copiada aqui. Para não baixar nenhuma das duas: `node instalar.mjs --sem-ecc`. Os 3 hooks opcionais do ECC não ligam sozinhos.

O instalador mantém a configuração que você já tem e guarda uma cópia com o final `.antes-do-pacotao`. Rode de novo para atualizar. Para desfazer: `node instalar.mjs --remover`. Ele apaga tudo o que instalou, inclusive a biblioteca ECC se foi ele que baixou. Ficam só as regras que você mudou no `TRAVAS.md` e, se sua configuração mudou nesse meio tempo, a cópia antiga.

A trava roda os testes do projeto em que o Claude estiver trabalhando. Em projeto baixado de desconhecido, olhe os testes antes.

Com o pacotão no computador, não coloque a trava também dentro do projeto, senão ela roda duas vezes. No GitHub, use só o passo 5 abaixo, junto com o arquivo `hooks/verificar.mjs`.

## Colocar em um projeto só

Serve para as conversas na nuvem, que não leem a configuração do seu computador.


1. Leia o que já existe na pasta do projeto, principalmente `CLAUDE.md`.
2. Junte as regras deste `CLAUDE.md` com as de lá. Não apague as antigas.
3. Copie `agents`, `skills` e `hooks` para a pasta `.claude` do projeto. O arquivo `hooks/trava.test.mjs` não precisa ir.
   O `TRAVAS.md` vai para a raiz do projeto, não para `.claude`: ali o Claude Code barra a edição e a regra nova não entra.
4. Junte o `settings.json` deste pacote com o `.claude/settings.json` do projeto, sem apagar o que já existe. A trava precisa do Node.js 18 ou mais novo.
5. Se o projeto estiver no GitHub, copie `github/verificar.yml` para `.github/workflows/verificar.yml`.
6. Escreva a `FICHA.md` da empresa. Não publique essa ficha nem a `MEMORIA.md` em repositório aberto.
7. Teste com um pedido comum e veja se aparecem "Conferido" e "Anotado".

## A trava

Toda vez que o Claude quer encerrar, ela faz três coisas:

1. Se ele editou arquivo ou rodou comando, roda os testes do projeto. Se falharem, ele volta e corrige, até 3 vezes. Depois disso, a trava avisa você e solta.
2. Em toda mensagem, se a resposta não tem "Conferido:", manda ele se revisar, uma vez.
3. Em toda mensagem, um segundo Claude (o juiz) confere se o trabalho e a revisão foram bem feitos. Ele vê só o pedido, o que foi feito de verdade e a resposta. Se reprovar, o primeiro refaz, até 2 vezes. Se continuar ruim, a trava avisa você.

### Suas regras viram trava

Mande gravar uma regra e ela vira uma linha no `TRAVAS.md` (no computador: `~/.claude/TRAVAS.md`). Daí em diante, sem configurar nada:

1. `hooks/lembrar.mjs` mostra todas as regras ao Claude a cada mensagem. Se o trabalho anterior foi cortado no meio, ele também avisa.
2. O juiz lê a resposta depois de escrita. Se ela quebrou uma regra, manda refazer. Você pode chegar a ver a versão errada.
3. `hooks/porteiro.mjs` age antes: para apagar, enviar, publicar ou pagar, abre um pedido de ok na tela. Reconhece os comandos e conectores comuns, não todos. O `git push` normal passa direto.

Onde a regra vale: em `~/.claude/TRAVAS.md`, em todos os projetos daquele computador. No `TRAVAS.md` de um projeto, só nele, e some se a pasta for apagada sem estar salva no GitHub. A nuvem só lê a do projeto.

No computador, o Claude Code pode pedir sua permissão para gravar a regra, porque a pasta `.claude` é protegida. Aprove, senão ela não entra.

Atualizar o pacotão não apaga suas regras. Um corte feito pelo botão de parar ou pelo assistente de voz não pode ser impedido: o Claude Code não deixa. A trava só ajuda a retomar.

Para trocar de sistema: roda em Windows, Mac e Linux com Node.js. Em outra IA, as regras são texto comum e vão junto, mas alguém precisa ligar os ganchos de lá: chame `trava.mjs` com `{"pedido", "acoes", "last_assistant_message"}` na entrada e troque o juiz em `PACOTAO_JUIZ_COMANDO`.

No teste do juiz, ele acertou 6 de 6: aprovou 3 respostas boas e reprovou uma conta errada, um teste que não foi feito e uma tarefa pela metade.

Ela acha sozinha os testes de Node (`npm test`) e de Python (`pytest`). Para outros casos, escreva os comandos em `.claude/verificar.txt`, um por linha.

Limites:
- Quando ele esquece o "Conferido:", a revisão é uma rodada a mais: demora e gasta um pouco mais.
- Sem testes no projeto, só a segunda parte funciona.
- O juiz também é um Claude e pode errar, para os dois lados. Ele não pesquisa na internet: confere com o que está na conversa.
- Toda mensagem gasta mais, até as simples: as regras vão junto e o juiz roda. Medido com "quanto é 15% de 80?" em conversa nova, 3 vezes: cerca de 40% a mais (US$ 0,096 contra 0,068, custo estimado) e 4 s em vez de 1 s. Trabalho maior também consulta a ECC e as skills. Ele usa o modelo Sonnet; para trocar, defina `PACOTAO_JUIZ_MODELO`.
- Se um teste já estava quebrado antes do pedido, o Claude também vai tentar corrigir.
- Teste passando prova só o que o teste cobre.
- O GitHub marca em vermelho, mas só impede juntar o código se você exigir essa verificação nas regras do branch.
- Vale só no Claude Code, não no chat comum do claude.ai.

## Testadas e deixadas de fora

- Caveman: não economizou em perguntas curtas.
- Hallmark e Taste: mais caras que o pedido normal, sem ganhar dele.
- Roast Room: cerca de 70 vezes mais cara e pior, no modo rápido.
- Claude SEO: achou 15 de 15 erros, igual ao Claude sem ela.
- Claude-Mem: lembrou de tudo, como a regra de memória, mas instala um programa que grava o que você faz e envia estatística por padrão.
- ECC completa: quase tudo é para programador e pesa em toda conversa. Fica como biblioteca de consulta, em `ecc-leve`.

São testes pequenos: servem de pista, não de prova.

## Créditos

`i-have-adhd` é de ayghri, sob licença MIT. `grill-me` é de Matt Pocock, sob licença MIT. `impeccable` é de Paul Bakaus, sob licença Apache 2.0. O texto dos dois está sem alteração em `guide.md` e `reference`; o `SKILL.md` é nosso. `whatsapp-clientes` é a `sms` de Corey Haines, sob licença MIT, também sem alteração em `guide.md` e `references`. As licenças estão na pasta de cada uma. `content-principles` é de Remy Gaskell.
