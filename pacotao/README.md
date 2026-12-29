# Pacotão

O que passou nos nossos testes, pronto para levar a outro computador. Não tem dados de nenhuma empresa.

## O que tem

| Peça | O que faz | O que o teste mostrou |
|---|---|---|
| `CLAUDE.md`, memória | Anota decisões em `MEMORIA.md` e lê na conversa seguinte | 18 de 18 lembranças, em 3 rodadas |
| `CLAUDE.md`, pedido falado | Melhora sozinho o pedido e pergunta só o que falta, até 3 perguntas | Perguntou nos 2 pedidos grandes e foi direto nos 2 simples |
| `CLAUDE.md`, ficha | Lê `FICHA.md` antes de escrever sobre a empresa | Sem ficha, 7 a 8 erros. Com ficha, nenhum |
| `CLAUDE.md`, decisão | Analisa por três lados e refaz as contas | Nota 9,0, contra 8,0 da pergunta comum |
| `agents/conferente.md` | Um segundo Claude confere o texto | Rodou sozinho em 4 de 4 pedidos |
| `skills/i-have-adhd` | Resposta curta e direta. Liga com `/i-have-adhd` | Mais fácil de ler, mas esquece alguns avisos |

Também aprovadas e baixadas do autor na hora da instalação: `grill-me` (mattpocock/skills) e `impeccable` (pbakaus/impeccable), só a parte de texto.

O pacote inteiro foi testado junto 2 vezes, com uma empresa inventada: anotou, lembrou e conferiu nas duas.

## Como colocar em um projeto

1. Leia o que já existe na pasta do projeto, principalmente `CLAUDE.md`.
2. Junte as regras deste `CLAUDE.md` com as de lá. Não apague as antigas.
3. Copie `agents` e `skills` para a pasta `.claude` do projeto.
4. Escreva a `FICHA.md` da empresa. Não publique essa ficha nem a `MEMORIA.md` em repositório aberto.
5. Teste com um pedido comum e veja se aparecem "Conferido" e "Anotado".

## Testadas e deixadas de fora

- Caveman: não economizou em perguntas curtas.
- Hallmark e Taste: mais caras que o pedido normal, sem ganhar dele.
- Roast Room: cerca de 70 vezes mais cara e pior, no modo rápido.
- Claude SEO: achou 15 de 15 erros, igual ao Claude sem ela.
- Claude-Mem: lembrou de tudo, como a regra de memória, mas instala um programa que grava o que você faz e envia estatística por padrão.
- ECC completa: quase tudo é para programador e pesa em toda conversa. Fica como biblioteca de consulta, em `ecc-leve`.

São testes pequenos: servem de pista, não de prova.

## Créditos

`i-have-adhd` é de ayghri, sob licença MIT. A licença está na pasta dela.
