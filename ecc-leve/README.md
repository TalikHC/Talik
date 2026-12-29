# ECC leve

Usa o conteúdo do [ECC](https://github.com/affaan-m/ECC) (293 skills, 94 comandos e 68 agentes) como biblioteca de consulta, sem instalar o plugin. O Claude procura num índice e lê só o guia de que precisa.

## Instalar em outro computador

Precisa de Claude Code, Git e Node.js 18 ou mais novo. Dentro desta pasta, rode **um** destes:

```
node instalar.mjs           # só a biblioteca (o padrão)
node instalar.mjs --hooks   # biblioteca + 3 hooks opcionais
```

Depois abra uma conversa nova e peça, por exemplo: "usa o ECC pra revisar a segurança desse código".

O instalador baixa a versão 2.2.3 do ECC, a mesma que foi testada, em `~/.ecc-library`, e coloca a skill `ecc-library` em `~/.claude/skills`. Com `--hooks`, ele também altera `~/.claude/settings.json`, mantendo o que já existe e guardando uma cópia em `settings.json.antes-do-ecc-leve`.

Para desfazer: `node instalar.mjs --remover`.

## Os 3 hooks opcionais

| Quando | O que faz |
|---|---|
| Antes do commit | Bloqueia se achar chave de API nos arquivos |
| Antes de comandos do git | Impede pular as verificações com `--no-verify` |
| Quando o Claude termina | Avisa você se sobrou `console.log` |

Eles valem só para commits feitos pelo Claude, em todos os seus projetos.

Limites:
- A checagem de chaves reconhece alguns formatos (Anthropic, OpenAI, GitHub, AWS e `api_key = "..."`), só em arquivos JS, TS, Python, Go e Rust. Ela **não** pega senhas comuns, `JWT_SECRET = "..."` nem arquivos `.env`.
- O Claude precisa rodar `git add` e `git commit` em comandos separados. Se juntar os dois, o hook pede para separar.
- `debugger` esquecido ou erro do ESLint, Pylint ou golint também bloqueia o commit.

## O que os testes mostraram

Mesma tarefa em todos: corrigir um arquivo com falhas de segurança.

| | Tokens ao abrir | Custo estimado | Tempo |
|---|---|---|---|
| Biblioteca (este padrão) | ~30 mil | US$ 0,55 | 96 s |
| Biblioteca + 3 hooks | ~30 mil | US$ 0,50 | 90 s |
| Plugin completo, hooks desligados | ~40 mil | US$ 0,49 | 67 s |
| Plugin completo com hooks | ~40 mil | US$ 0,83 | 125 s |

Todas corrigiram as 11 falhas, menos a rodada com os 3 hooks: ela corrigiu 10 e deixou o login sem limite de tentativas. Os hooks não apareceram nessa tarefa, então deve ser variação normal entre rodadas.

Foi uma rodada de cada, com um arquivo pequeno: serve como pista, não como prova. Vale repetir com um projeto de verdade.

## Créditos

O ECC é de Affaan Mustafa, sob licença MIT. Este kit não copia o código dele: baixa do repositório original e chama os scripts de lá.
