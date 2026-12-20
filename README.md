<div align="center">

# 🗺️ Geo-Explorer

### Servidor MCP para trilhas de aprendizagem com IA

Trilhas, desafios, quizzes corrigidos no servidor, XP e **certificados assinados e verificáveis**.

[![Node.js](https://img.shields.io/badge/Node.js-18.17%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![MCP](https://img.shields.io/badge/MCP-server-6E56CF)](https://modelcontextprotocol.io)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)](#-docker)
[![Tests](https://img.shields.io/badge/tests-150%2B%20(Jest)-C21325?logo=jest&logoColor=white)](#-testes-e-qualidade)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](#-licença)

<br>

<img src="docs/screenshots/02-certificado-valido.png" alt="Página pública de verificação de certificado do Geo-Explorer" width="640">

</div>

> Plataforma de aprendizagem exposta como um **servidor MCP (Model Context Protocol)** em **Node.js + TypeScript**, desenvolvida durante o **Bootcamp IBM Bob: IA de Nível Empresarial para Desenvolvedores e Tech Leaders**.

---

## 📑 Índice

* [Início rápido](#-início-rápido)
* [O que o Geo-Explorer faz](#-o-que-o-geo-explorer-faz)
* [Telas](#️-telas)
* [Trilhas disponíveis](#-trilhas-disponíveis)
* [Ferramentas MCP](#-ferramentas-mcp)
* [Quizzes com correção no servidor](#-quizzes-com-correção-no-servidor)
* [Servidor HTTP e verificação pública](#-servidor-http-e-verificação-pública)
* [Resources e Prompts](#-resources-e-prompts)
* [Como o progresso e os certificados funcionam](#-como-o-progresso-e-os-certificados-funcionam)
* [Arquitetura](#️-arquitetura)
* [Como executar](#-como-executar)
* [Configuração](#️-configuração)
* [Conectando a um cliente MCP](#-conectando-a-um-cliente-mcp)
* [Docker](#-docker)
* [Testes e qualidade](#-testes-e-qualidade)
* [Limitações conhecidas](#️-limitações-conhecidas)
* [Roadmap](#-roadmap)
* [Licença](#-licença)

---

## ⚡ Início rápido

```bash
git clone <url-do-repositorio>
cd Geo-Explorer
npm install && npm run build
node dist/index.js http --port 8080   # verificação pública em http://localhost:8080
```

Para usar como servidor MCP, veja [Conectando a um cliente MCP](#-conectando-a-um-cliente-mcp).

---

## ✨ O que o Geo-Explorer faz

* 📚 **9 trilhas** e 77 módulos com módulos por nível, carga horária, tópicos e pré-requisitos, e um **roteiro de estudo** em ordem topológica;
* 🔎 **Busca** por assunto em trilhas, módulos e desafios (sem diferenciar acentos/maiúsculas);
* 💻 **Desafios práticos** (39, em todos os níveis de todas as trilhas) e **avaliação por requisitos** com nota, aprovação e XP;
* 🧠 **Quizzes** (120 questões, cobrindo todos os módulos) **corrigidos no servidor**, com gabarito comentado e XP no primeiro acerto;
* 👤 **Usuários e progresso**: matrícula, conclusão de módulos (respeitando pré-requisitos), painel, recomendações do próximo passo;
* 🏅 **Gamificação**: XP, ranks, sequência de dias (streak), 11 conquistas e **ranking** global ou por trilha;
* 📜 **Certificados** persistentes, assinados com HMAC-SHA256, com verificação real (autêntico / revogado / adulterado / inexistente), revogação e HTML pronto para impressão;
* 🌐 **Verificação pública** de certificados por página web e API JSON (servidor HTTP somente leitura, sem dependências);
* 🔒 **Privacidade**: exclusão completa dos dados de uma pessoa (LGPD).

## 🖼️ Telas

O protocolo MCP roda por stdio (sem interface), mas o projeto inclui uma **superfície web somente leitura** para a verificação pública de certificados, além do **certificado em HTML** pronto para impressão. As capturas abaixo foram geradas rodando o próprio projeto com dados de exemplo.

### Verificação pública de certificados

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/01-verificacao-home.png" alt="Tela inicial com formulário de verificação"></td>
    <td width="50%"><img src="docs/screenshots/02-certificado-valido.png" alt="Resultado: certificado válido"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Início</b> · formulário com o código <code>GEO-XXXX-XXXX-XXXX</code></sub></td>
    <td align="center"><sub><b>Válido</b> · titular, trilha, nível, data e base da emissão</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/03-certificado-revogado.png" alt="Resultado: certificado revogado"></td>
    <td width="50%"><img src="docs/screenshots/04-certificado-nao-encontrado.png" alt="Resultado: certificado não encontrado"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Revogado</b> · o motivo da revogação nunca é exposto</sub></td>
    <td align="center"><sub><b>Não encontrado</b> · código inexistente</sub></td>
  </tr>
</table>

### Certificado em HTML

<div align="center">
  <img src="docs/screenshots/05-certificado-html.png" alt="Certificado de conclusão em HTML" width="760">
  <br>
  <sub>Gerado em <code>&lt;GEO_DATA_DIR&gt;/certificates/&lt;código&gt;.html</code> ao emitir o certificado</sub>
</div>

> 💡 Para reproduzir: `npm run build`, emita um certificado via MCP e rode `node dist/index.js http --port 8080`.

---

## 🧭 Trilhas disponíveis

| Trilha | Módulos | Horas | Níveis |
| ------ | ------: | ----: | ------ |
| ☕ Java (`java`) | 8 | 77 | iniciante · intermediário · avançado |
| 🟢 Node.js (`node`) | 11 | 68 | iniciante · intermediário · avançado |
| ⚛️ React (`react`) | 9 | 59 | iniciante · intermediário · avançado |
| 🐍 Python (`python`) | 9 | 73 | iniciante · intermediário · avançado |
| 🔷 TypeScript (`typescript`) | 8 | 49 | iniciante · intermediário · avançado |
| 🚢 DevOps (`devops`) | 8 | 70 | iniciante · intermediário · avançado |
| 🐹 Go (`go`) | 8 | 67 | iniciante · intermediário · avançado |
| 🗄️ SQL e Banco de Dados (`sql`) | 8 | 62 | iniciante · intermediário · avançado |
| 🛡️ Segurança de Aplicações (`seguranca`) | 8 | 60 | iniciante · intermediário · avançado |

Nomes alternativos são aceitos (`Node.js`, `ts`, `k8s`, `golang`, `postgres`, `appsec`…) e erros de digitação geram sugestão (`Você quis dizer "python"?`). O catálogo (`src/data/trails.json`) é **validado na inicialização**: ids únicos, pré-requisitos existentes, sem ciclos e sem dependência de nível superior.

---

## 🔧 Ferramentas MCP

| Ferramenta | Descrição | Parâmetros |
| ---------- | --------- | ---------- |
| `list_technologies` | Trilhas disponíveis, com resumo | — |
| `get_trail` | Detalhes de uma trilha | `tech` |
| `get_learning_path` | Ordem de estudo com horas acumuladas | `tech`, `level?` |
| `search_content` | Busca em trilhas, módulos e desafios | `query`, `tech?`, `limit?` |
| `generate_challenge` | Desafio prático (evita os já concluídos se `userName` for informado) | `tech`, `level`, `userName?` |
| `submit_challenge` | Registra a avaliação de um desafio | `userName`, `challengeId`, `requirementsMet[]`, `hintsUsed?` |
| `generate_quiz` | Quiz de múltipla escolha **sem gabarito**; com `userName`, prioriza questões ainda não acertadas | `tech?`, `level?`, `moduleId?`, `count?`, `userName?` |
| `submit_quiz` | Corrige no servidor, concede XP no 1º acerto de cada questão e devolve gabarito + explicações | `userName`, `answers[{questionId, choice}]` |
| `get_leaderboard` | Ranking por XP, global ou de uma trilha (mostra nomes: use com critério) | `tech?`, `limit?` |
| `enroll` | Matricula em uma trilha | `userName`, `tech`, `level?` |
| `complete_module` | Conclui um módulo (valida pré-requisitos, dá XP) | `userName`, `moduleId`, `tech?` |
| `get_progress` | Painel: XP, rank, streak, conquistas, andamento e elegibilidade a certificados | `userName`, `tech?` |
| `recommend_next` | Próximos módulos e um desafio do nível atual | `userName?`, `tech?` |
| `issue_certificate` | Emite certificado assinado (idempotente) | `userName`, `tech`, `level?` |
| `verify_certificate` | Verifica autenticidade e situação | `certificateId` |
| `revoke_certificate` | Revoga um certificado | `certificateId`, `reason?` |
| `list_certificates` | Lista certificados com filtros | `userName?`, `tech?`, `includeRevoked?` |
| `delete_user_data` | Apaga progresso e certificados da pessoa | `userName`, `confirm` |

Todas possuem *annotations* MCP (`readOnlyHint`, `destructiveHint`, `idempotentHint`) para que os clientes saibam quais pedem confirmação. Erros de domínio retornam `isError: true` com mensagem legível; erros inesperados são registrados em stderr e **não vazam detalhes internos** ao cliente.

## 📎 Resources e Prompts

**Resources**: `geo://trails` (catálogo, JSON) e `geo://trails/<tech>` (roteiro em Markdown, um por trilha).

**Prompts**: `study_plan` (plano semanal), `review_challenge` (revisa o código e chama `submit_challenge`), `quiz_me` (conduz um quiz interativo com `generate_quiz`/`submit_quiz`) e `explain_module` (explicação com exemplos e exercícios).

---

## 🧠 Quizzes com correção no servidor

Diferente dos desafios (cuja avaliação é declarada pelo cliente), o quiz é **corrigido pelo servidor**: `generate_quiz` entrega apenas enunciado e alternativas (`A`, `B`, `C`…) e `submit_quiz` compara com o gabarito guardado no servidor, que só é revelado depois do envio, junto com a explicação de cada questão.

```text
generate_quiz(tech, level?, moduleId?, count?) → responde → submit_quiz(userName, answers) → nota + gabarito + XP
```

* **XP (anti-farm):** 5 / 10 / 20 XP (módulo iniciante / intermediário / avançado) **apenas na primeira vez** que cada questão é acertada. Refazer o quiz não rende XP.
* **Aprovação:** nota ≥ `GEO_PASS_SCORE`. Quizzes com menos de 3 questões não contam para aprovação nem conquistas.
* **Sem repetição desnecessária:** com `userName`, `generate_quiz` prioriza questões ainda não acertadas.
* **Banco:** `src/data/quizzes.json`, 120 questões ligadas aos módulos e **validadas na inicialização** (ids únicos, módulo existente na trilha certa, 2 a 5 alternativas distintas, gabarito dentro das alternativas, explicação obrigatória). Um teste garante que todo módulo do catálogo tem ao menos uma questão.

---

## 🌐 Servidor HTTP e verificação pública

```bash
node dist/index.js http --port 8080          # ou: npm run dev -- http
```

Servidor **somente leitura**, em `node:http`, sem dependências, pensado para publicar a verificação dos certificados:

| Rota | Descrição |
| ---- | --------- |
| `GET /` | Página com formulário de verificação |
| `GET /verify/GEO-XXXX-XXXX-XXXX` | Página de resultado (válido / revogado / inconsistente / não encontrado) |
| `GET /api/verify/<código>` | Mesmo resultado em JSON (`200`, ou `404` se não existir; CORS aberto) |
| `GET /api/trails`, `/api/trails/<tech>` | Catálogo público |
| `GET /health` | Verificação de saúde |

Decisões de segurança: só `GET`/`HEAD` (escrita → `405`); **nunca** expõe progresso, ranking, usuários, assinaturas nem o *motivo* de uma revogação; registros adulterados não mostram nenhum dado; todo texto dinâmico é escapado; CSP restritiva (`default-src 'none'`), `nosniff`, `X-Frame-Options: DENY`; limite de 60 requisições/min por IP (`429`); URLs limitadas a 300 caracteres. Por padrão escuta só em `127.0.0.1`: para publicar, use `GEO_HTTP_HOST=0.0.0.0` **atrás de um proxy reverso com HTTPS** (o servidor não termina TLS).

> ℹ️ Este não é um transporte MCP: o protocolo continua sendo servido por stdio. O HTTP é uma superfície à parte, com os mesmos dados (mesma pasta e mesmo `secret.key`).

---

## 🏆 Como o progresso e os certificados funcionam

```text
enroll → complete_module (…) → generate_challenge → submit_challenge → issue_certificate → verify_certificate
```

**Identidade.** O usuário é identificado pelo nome normalizado (`"João Silva"` = `"joao silva"`). Não há senha: o Geo-Explorer foi pensado para uso local/pessoal (veja [limitações](#️-limitações-conhecidas)).

**XP.** Módulo: 10 XP por hora de carga. Desafio (apenas na 1ª aprovação): 50 / 100 / 200 XP (iniciante / intermediário / avançado) × nota, com −10% por dica usada (mínimo 50%). Quiz: 5 / 10 / 20 XP por questão, só no primeiro acerto. `rank = ⌊√(XP/50)⌋ + 1`.

**Avaliação de desafios.** Quem revisou o código (normalmente o assistente de IA) informa, em `requirementsMet`, quais requisitos foram atendidos. Nota = % atendido; aprova a partir de `GEO_PASS_SCORE` (padrão 70).

**Certificados.** A *base* de cada certificado é:

* `verified`: o progresso registrado comprova a conclusão (todos os módulos do nível — ou da trilha, para `completo` — **e** ao menos um desafio aprovado em cada nível exigido);
* `self-declared`: não há progresso que comprove. Com `GEO_STRICT_CERTIFICATES=true` o certificado é **recusado**, listando o que falta.

Cada certificado tem código `GEO-XXXX-XXXX-XXXX` e uma assinatura HMAC dos seus campos imutáveis (incluindo o nome do titular, a partir da assinatura v2; certificados antigos são aceitos, mas `verify` avisa que o nome neles não é protegido). `verify_certificate` devolve `valid`, `revoked`, `tampered` (registro alterado no disco) ou `not_found`. Verificação pela linha de comando:

```bash
node dist/index.js verify GEO-ABCD-1234-WXYZ   # JSON; código de saída 0 se válido, 1 se não
```

Ao emitir, o HTML do certificado também é gravado em `<GEO_DATA_DIR>/certificates/<código>.html` (todo texto dinâmico é escapado).

### Conquistas

Primeiros Passos · Desafiante · Perfeccionista · Em Chamas (3 dias seguidos) · Nível Concluído · Mestre da Trilha · Poliglota (3 tecnologias) · Mente Afiada (100% em um quiz de 3+ questões) · Mestre dos Quizzes (5 quizzes aprovados) · Meio Milhar (500 XP) · Lenda Geo (2000 XP)

---

## 🏗️ Arquitetura

```text
Cliente MCP / Assistente de IA
            │  stdio (JSON-RPC)
            ▼
   mcp/server.ts ──► tools.ts · resources.ts · prompts.ts      (camada de protocolo)
            │
            ▼
   container.ts  (injeção de dependências)
            │
   ┌────────┼───────────┬──────────────┬───────────────┬───────────┐
   ▼        ▼           ▼              ▼               ▼           ▼
 Trail   Challenge   Progress     Certificate        Search       Quiz
 Service  Service    Service       Service           Service     Service
   │        │           │              │                          │
   │        │           └──────┬───────┘                          │
   ▼        ▼                  ▼                                  ▼
 data/*.json            storage/store.ts (JsonFileStore | MemoryStore)   data/quizzes.json

   http/server.ts ──► (mesmos serviços, somente leitura)   ← verificação pública
```

Os serviços não conhecem o MCP nem o sistema de arquivos: recebem `Store`, relógio e RNG por injeção, o que torna os testes determinísticos. A camada MCP é fina e `tools.ts` é independente do SDK.

```text
src/
├── index.ts               CLI (servidor, verify, --help, --version)
├── config.ts · logger.ts · errors.ts · validation.ts · types.ts · version.ts
├── container.ts           monta os serviços (persistente ou em memória)
├── mcp/                   server · tools · resources · prompts
├── http/server.ts         verificação pública de certificados e catálogo (somente leitura)
├── services/              trail · challenge · quiz · progress · certificate · search · achievements
├── storage/store.ts       gravação atômica em JSON
└── data/                  trails.json · challenges.json · quizzes.json
tests/                     13 arquivos de teste · scripts/smoke.js (teste do protocolo stdio)
```

---

## 🚀 Como executar

Pré-requisitos: **Node.js 18.17+** e **npm**.

```bash
npm install
npm run dev          # desenvolvimento (tsx)
npm run build && npm start
```

> ℹ️ O servidor fala JSON-RPC **pelo stdout**. Por isso todos os logs vão para **stderr**, e a regra de lint `no-console` está ativa.

## ⚙️ Configuração

Variáveis de ambiente (veja `.env.example`):

| Variável | Padrão | Descrição |
| -------- | ------ | --------- |
| `GEO_DATA_DIR` | `~/.geo-explorer` | Pasta de dados (`progress.json`, `certificates.json`, `secret.key`). `:memory:` desativa a persistência |
| `GEO_CERT_SECRET` | gerado em `secret.key` (0600) | Segredo HMAC (≥ 16 caracteres) |
| `GEO_STRICT_CERTIFICATES` | `false` | Só emite certificados com conclusão comprovada |
| `GEO_PASS_SCORE` | `70` | Nota mínima (1–100) para aprovar um desafio |
| `GEO_LOG_LEVEL` | `info` | `debug` · `info` · `warn` · `error` · `silent` |
| `GEO_TIMEZONE` | `America/Sao_Paulo` | Fuso das datas nos certificados e do "dia" usado na sequência (streak) |
| `GEO_HTTP_PORT` | `8080` | Porta do comando `http` (0 = porta livre aleatória) |
| `GEO_HTTP_HOST` | `127.0.0.1` | Interface do comando `http`; use `0.0.0.0` em contêiner, atrás de proxy HTTPS |

⚠️ **Faça backup de `secret.key`**: sem o mesmo segredo, certificados já emitidos passam a ser reportados como `tampered`.

## 🔗 Conectando a um cliente MCP

Exemplo para o **Claude Desktop** (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "geo-explorer": {
      "command": "node",
      "args": ["/caminho/absoluto/para/geo-explorer/dist/index.js"],
      "env": { "GEO_STRICT_CERTIFICATES": "true" }
    }
  }
}
```

## 🐳 Docker

```bash
docker build -t geo-explorer .
docker run -i --rm -v geo-data:/data geo-explorer          # servidor MCP (stdio)
docker run --rm -v geo-data:/data geo-explorer verify GEO-ABCD-1234-WXYZ
docker compose run --rm geo-explorer
docker compose --profile web up verify-web         # verificação pública em http://localhost:8080
```

A imagem é multi-stage, roda como usuário não-root e guarda os dados no volume `/data`.

---

## 🧪 Testes e qualidade

```bash
npm test                 # Jest (ts-jest)
npm run test:coverage
npm run lint && npm run typecheck
npm run build && npm run smoke   # sobe o servidor real e testa o protocolo via stdio
npm run verify           # lint + typecheck + testes + build
```

A suíte (150+ testes) cobre: validação do catálogo e do banco de quizzes, correção e anti-farm de XP dos quizzes, ranking, o servidor HTTP real (escape, CSP, métodos, limite de requisições, ausência de vazamento de dados), learning path, desafios e avaliação, progresso/XP/conquistas/streak, certificados (assinatura, adulteração, revogação, modo estrito, XSS), persistência atômica e arquivo corrompido, ferramentas/resources/prompts e a CLI. O `smoke` sobe o servidor real, falha se qualquer linha do stdout não for JSON-RPC e também inicia o servidor HTTP em outro processo para conferir a verificação pública do certificado emitido via MCP. O workflow `.github/workflows/ci.yml` roda tudo em Node 18, 20 e 22 e valida a imagem Docker.

## ⚠️ Limitações conhecidas

* **Sem autenticação**: quem controla o servidor controla os dados. Não exponha-o a usuários não confiáveis; o nome do usuário não é uma credencial.
* **A avaliação dos desafios é declarada pelo cliente** (`requirementsMet`); o servidor calcula nota e XP, mas não executa nem lê o código.
* **Quiz sem identidade forte:** como não há senha, quem souber o nome de uma pessoa pode enviar respostas em nome dela (e o ranking mostra nomes). Use apenas em ambientes confiáveis.
* **Persistência em JSON**: adequada para uso pessoal/local. Vários processos no mesmo diretório são seguros (cada gravação usa um lock em arquivo e nenhuma atualização se perde), mas o desempenho cai com muitos dados: o arquivo inteiro é regravado a cada operação. Para volume maior, o próximo passo é SQLite atrás da interface `Store`.
* **Exclusão (LGPD)**: `delete_user_data` remove progresso, registros de certificado e os arquivos HTML gerados. Cópias que você mesmo fez (backups, HTML enviado a terceiros) estão fora do alcance do servidor.
* **Revogação**: é protegida por assinatura (não dá para "desrevogar" ou editar motivo/data sem ser detectado), mas quem tem acesso de escrita ao disco ainda pode apagar o registro inteiro. Uma lista de revogação externa/append-only exigiria um serviço fora do arquivo local.
* A verificação pública (`http`) lê os mesmos arquivos e o mesmo segredo do servidor MCP: ela só funciona publicada junto com eles (mesmo volume/máquina). Não há assinatura com chave pública, então terceiros não verificam offline.

## 🔮 Roadmap

Já entregue: persistência, usuários, progresso, conquistas, certificados com verificação assinada, **quizzes com correção no servidor**, **trilhas Go, SQL e Segurança**, **ranking**, **verificação pública por HTTP** e expansão do protocolo (resources/prompts/annotations).

Próximos passos naturais:

* 🗄️ Banco de dados (SQLite/PostgreSQL) atrás da interface `Store`;
* 🌐 Transporte MCP via HTTP (Streamable HTTP) com autenticação;
* 🔑 Assinatura com chave pública (Ed25519) para verificação offline de certificados;
* 🤖 Desafios gerados por LLM;
* 📈 Mais trilhas (Rust, Mobile, Dados/BI) e conteúdos/recursos de estudo por módulo;
* ⏱️ Repetição espaçada: reapresentar questões de quiz erradas em intervalos crescentes;
* ⬆️ Migrar o SDK MCP para a série 1.x (`McpServer` + `zod`).

## 🎓 Contexto Acadêmico

Projeto desenvolvido como parte do **Bootcamp IBM Bob: IA de Nível Empresarial para Desenvolvedores e Tech Leaders**, aplicando conceitos de IA, agentes, ferramentas e Model Context Protocol ao desenvolvimento de software moderno.

## 📜 Licença

Este projeto está licenciado sob a licença **MIT**.

---

<div align="center">

### 🚀 Geo-Explorer

**Explorando conhecimento através de IA, ferramentas e desenvolvimento de software.**

</div>
