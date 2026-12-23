<div align="center">

# Geo-Explorer

**Servidor MCP de trilhas de aprendizagem com quizzes, desafios, XP e certificados verificáveis**

[![CI](https://github.com/adanwilliamdev/Geo-Explorer/actions/workflows/ci.yml/badge.svg)](https://github.com/adanwilliamdev/Geo-Explorer/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)
![MCP SDK](https://img.shields.io/badge/MCP_SDK-1.x-6E56CF)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-yellow)

</div>

## Sumário

[Visão geral](#visão-geral) · [Telas](#telas) · [Início rápido](#início-rápido) · [Trilhas](#trilhas) · [Ferramentas MCP](#ferramentas-mcp) · [Certificação](#certificação) · [HTTP](#api-de-verificação) · [Arquitetura](#arquitetura) · [Configuração](#configuração) · [Qualidade](#qualidade) · [Limitações](#limitações) · [Roadmap](#roadmap)

## Visão geral

O Geo-Explorer conecta um assistente de IA, via [Model Context Protocol](https://modelcontextprotocol.io), a uma plataforma de estudo:

- **9 trilhas, 77 módulos, 39 desafios e 120 questões**, com pré-requisitos e busca por assunto.
- **Quizzes corrigidos no servidor**, com identificador de uso único e XP apenas no acerto de primeira.
- **Progresso e gamificação**: XP, ranks, sequência de dias, conquistas e ranking.
- **Certificados assinados com HMAC-SHA256**, com revogação e detecção de adulteração.
- **Verificação pública** por página web e API JSON, somente leitura.
- **Exclusão de dados** do usuário (LGPD).

## Telas

O MCP roda por stdio, sem interface. As telas abaixo são da verificação pública e do certificado, geradas com dados de exemplo.

| Verificação | Certificado válido |
| --- | --- |
| <img src="docs/screenshots/01-verificacao-home.png" alt="Formulário de verificação"> | <img src="docs/screenshots/02-certificado-valido.png" alt="Certificado válido"> |
| **Revogado** | **Não encontrado** |
| <img src="docs/screenshots/03-certificado-revogado.png" alt="Certificado revogado"> | <img src="docs/screenshots/04-certificado-nao-encontrado.png" alt="Certificado não encontrado"> |

### Certificado para impressão

<img src="docs/screenshots/05-certificado-html.png" alt="Certificado de conclusão em HTML">

## Início rápido

Requer **Node.js 22 ou superior**.

```bash
git clone https://github.com/adanwilliamdev/Geo-Explorer.git
cd Geo-Explorer
npm ci
npm run build
npm start                               # servidor MCP (stdio)
node dist/index.js http --port 8080     # verificação em http://localhost:8080
```

### Conectando a um cliente MCP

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

### Docker

```bash
docker build -t geo-explorer .
docker run -i --rm -v geo-data:/data geo-explorer          # servidor MCP (stdio)
docker run --rm -v geo-data:/data geo-explorer verify GEO-ABCD-1234-WXYZ
docker compose run --rm geo-explorer
docker compose --profile web up verify-web         # verificação pública em http://localhost:8080
```

A imagem é multi-stage, roda como usuário não-root e guarda os dados no volume `/data`.

## Trilhas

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

## Ferramentas MCP

| Ferramenta | Descrição | Parâmetros |
| ---------- | --------- | ---------- |
| `list_technologies` | Trilhas disponíveis, com resumo | — |
| `get_trail` | Detalhes de uma trilha | `tech` |
| `get_learning_path` | Ordem de estudo com horas acumuladas | `tech`, `level?` |
| `search_content` | Busca em trilhas, módulos e desafios | `query`, `tech?`, `limit?` |
| `generate_challenge` | Desafio prático (evita os já concluídos se `userName` for informado) | `tech`, `level`, `userName?` |
| `submit_challenge` | Registra a avaliação de um desafio | `userName`, `challengeId`, `requirementsMet[]`, `hintsUsed?` |
| `generate_quiz` | Quiz de múltipla escolha **sem gabarito**; com `userName`, prioriza questões ainda não acertadas | `tech?`, `level?`, `moduleId?`, `count?`, `userName?` |
| `submit_quiz` | Corrige no servidor, concede XP no 1º acerto de cada questão e devolve gabarito + explicações | `userName`, `quizId`, `answers[{questionId, choice}]` |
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

**Resources:** `geo://trails` e `geo://trails/<tech>`.
**Prompts:** `study_plan`, `review_challenge`, `quiz_me` e `explain_module`.

## Certificação

```text
enroll → complete_module → submit_challenge → generate_quiz → submit_quiz → issue_certificate
```

| Base | Critério por nível exigido |
| --- | --- |
| `verified` (exibido como "Progresso registrado") | Todos os módulos, um desafio aprovado e um quiz aprovado com 3 ou mais questões do nível |
| `self-declared` | Requisitos não registrados; recusado quando `GEO_STRICT_CERTIFICATES=true` |

- **Quiz:** `generate_quiz` devolve um `quizId` válido por 1 hora. `submit_quiz` exige todas as questões e aceita um único envio. Quizzes em aberto se perdem ao reiniciar o servidor.
- **XP:** módulos valem 10 XP por hora; desafios, 50/100/200 XP conforme o nível e a nota; quizzes, 5/10/20 XP por acerto na primeira tentativa.
- **Verificação:** `valid`, `revoked`, `tampered` ou `not_found`. Também por linha de comando: `node dist/index.js verify <código>`.

## API de verificação

| Rota | Descrição |
| --- | --- |
| `GET /` | Formulário de verificação |
| `GET /verify/<código>` | Página de resultado |
| `GET /api/verify/<código>` | Resultado em JSON |
| `GET /api/trails`, `/api/trails/<tech>` | Catálogo |
| `GET /health` | Saúde do serviço |

Aceita apenas `GET` e `HEAD`, aplica CSP restritiva e limita a 60 requisições por minuto por IP. Não expõe progresso, ranking, assinaturas nem motivo de revogação. Não termina TLS: publique atrás de um proxy HTTPS.

## Arquitetura

```text
Cliente MCP ── stdio ──► mcp/ (tools, resources, prompts) ─┐
                                                           ├─► services/ ─► storage/ (JSON ou memória)
Navegador ──── HTTP ───► http/ (somente leitura) ──────────┘        └─────► data/ (catálogo)
```

Os serviços recebem armazenamento, relógio e sorteio por injeção de dependências, o que torna os testes determinísticos.

## Configuração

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
| `GEO_TRUST_PROXY` | `false` | Lê o IP do `X-Forwarded-For`; ative só atrás de proxy confiável |
| `GEO_HTTP_HOST` | `127.0.0.1` | Interface do comando `http`; use `0.0.0.0` em contêiner, atrás de proxy HTTPS |

⚠️ **Faça backup de `secret.key`**: sem o mesmo segredo, certificados já emitidos passam a ser reportados como `tampered`.

## Qualidade

```bash
npm run verify   # lint, typecheck, testes e build
npm run smoke    # servidor real via stdio e HTTP
```

São 155 testes com Jest. O CI executa em Node 22 e 24 e valida a imagem Docker.

## Limitações

- **Sem autenticação:** o usuário é identificado pelo nome. Use apenas em ambientes confiáveis.
- **Progresso declarado pelo cliente:** o servidor não executa código nem confirma que um módulo foi estudado. O certificado atesta registros na plataforma, não competência auditada.
- **Banco de quizzes público:** o gabarito está no repositório, e um quiz reprovado pode ser refeito.
- **Persistência em JSON:** adequada para uso local; o arquivo é regravado a cada operação.

## Roadmap

- [ ] Correção automática de desafios em ambiente isolado
- [ ] Transporte Streamable HTTP com autenticação
- [ ] Persistência em SQLite ou PostgreSQL
- [ ] QR code e PDF no certificado
- [ ] Repetição espaçada nos quizzes

## Contexto

Projeto desenvolvido no **Bootcamp IBM Bob: IA de Nível Empresarial para Desenvolvedores e Tech Leaders**.

## Autor

**Adan William Oliveira Santos** · [GitHub](https://github.com/adanwilliamdev) · [LinkedIn](https://linkedin.com/in/awosantos)

## Licença

MIT.
