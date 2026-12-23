# Changelog

## [2.2.0] - 2026-12-22

### Alterado (incompatível)
- `submit_quiz` exige o `quizId` de `generate_quiz` (uso único, válido por 1 h).
- XP de quiz só é concedido no acerto na primeira tentativa.
- Certificado `verified` passa a exigir quiz aprovado em cada nível.
- Node.js mínimo: 22.

### Alterado
- SDK MCP atualizado para 1.32.3.
- Rótulo do certificado: "Progresso registrado".

### Adicionado
- `GEO_TRUST_PROXY` para rate limit atrás de proxy reverso.

## 2.1.0

### Novidades
- **Quizzes corrigidos no servidor**: `generate_quiz` (sem gabarito; prioriza questões ainda não acertadas) e `submit_quiz` (nota, gabarito comentado, XP). Banco de 120 questões (`src/data/quizzes.json`) cobrindo todos os módulos, validado na inicialização. XP de 5/10/20 por questão apenas no primeiro acerto (sem "farm"); quizzes com menos de 3 questões não contam para aprovação nem conquistas.
- **Três novas trilhas**: Go, SQL e Banco de Dados e Segurança de Aplicações (24 módulos, 18 desafios novos; aliases como `golang`, `postgres`, `appsec`). O catálogo passa a ter 9 trilhas, 77 módulos e 39 desafios.
- **Ranking** (`get_leaderboard`): global ou por trilha (XP ganho naquela trilha), com posições compartilhadas em empates.
- **Servidor HTTP somente leitura** (`geo-explorer http [--port N] [--host H]`, `GEO_HTTP_PORT`/`GEO_HTTP_HOST`): página pública de verificação de certificados, `GET /api/verify/<código>` (JSON), catálogo de trilhas e `/health`. Sem dependências novas; CSP restritiva, limite de requisições por IP, e nunca expõe progresso, ranking, assinaturas nem o motivo de revogações.
- 3 novas conquistas (Mente Afiada, Mestre dos Quizzes, Lenda Geo), prompt `quiz_me` e painel de progresso com o domínio das questões por trilha (`trails[].quiz`).
- Docker Compose com o perfil `web` para a verificação pública; `npm run http`.

### Compatibilidade
- Nenhuma ferramenta, parâmetro ou campo existente foi removido ou renomeado. Os campos novos (`quizzesPassed`, `questionsMastered`, `trails[].quiz`) são aditivos, e `progress.json` antigo continua válido (o campo `quiz` é criado sob demanda).
- Tecnicamente observável: `list_technologies` e `resources/list` passam a listar 9 trilhas.

### Qualidade
- Suíte de 115 para 150+ testes, incluindo o servidor HTTP real em porta efêmera; o `smoke` agora também valida o fluxo de quiz e a verificação pública entre processos.

## Não lançado

### Correções
- **Nome do titular adulterável**: a assinatura HMAC não cobria `userName`, então editar o nome em `certificates.json` mantinha o certificado `valid` (e o HTML reemitido exibia o nome falso). Novos certificados usam a assinatura v2 (`sigVersion: 2`), que cobre o nome e usa serialização JSON (sem ambiguidade de separador). Certificados antigos continuam válidos, mas `verify` avisa que a assinatura legada não protege o nome; para obter a proteção, revogue e reemita.
- **`delete_user_data` deixava dados pessoais em disco**: os arquivos `certificates/<código>.html` (com o nome da pessoa) não eram apagados. Agora são removidos antes dos registros (se a remoção falhar, nada é apagado e a operação pode ser repetida), com proteção contra path traversal.
- **Certificados duplicados em emissão simultânea**: a checagem "já existe?" ficava fora do lock de escrita. Agora a verificação e a gravação ocorrem na mesma seção crítica (o caminho rápido sem lock continua para chamadas idempotentes).
- **Streak em UTC**: o dia da atividade e da sequência agora usa o fuso `GEO_TIMEZONE` (antes, atividade após as 21h em Brasília contava como o dia seguinte e quebrava a sequência).
- **Revogação adulterável**: o estado de revogação passou a ser assinado (`revocationSignature`). Voltar `valid: true` ou editar motivo/data de uma revogação agora resulta em `revoked`/`tampered`. Registros revogados no formato antigo continuam revogados.
- **Corrida no `secret.key`**: criação com `wx`; se outro processo criou o arquivo primeiro, o segredo dele é reutilizado em vez de sobrescrito.
- **Perda de dados com vários processos**: `JsonFileStore.update` agora é protegido por lock em arquivo (com remoção de lock abandonado e tempo limite).

## 2.0.0

### Correções
- **Protocolo**: o ponto de entrada usava `console.log` (stdout), o que corrompia o JSON-RPC do transporte stdio. Logs agora vão somente para stderr e a regra `no-console` impede regressões.
- **`verify_certificate`** sempre retornava `valid: true`, inclusive para certificados revogados. Agora distingue `valid`, `revoked`, `tampered` e `not_found`.
- **XSS** no HTML do certificado: todo texto dinâmico passa por escape.
- IDs de certificado deixaram de usar `Math.random()` (agora `crypto`, base32 sem caracteres ambíguos) e os certificados são assinados com HMAC-SHA256.
- `issue_certificate` não aceita mais trilha/nível inexistentes nem nomes com caracteres de controle.
- `generateMultipleChallenges` não normalizava a tecnologia; IDs de desafio deixaram de conter timestamp (agora são estáveis).
- O SDK MCP 0.5.x é somente ESM e o projeto compila para CommonJS: o servidor falhava com `ERR_REQUIRE_ESM` no Node 18/20. O SDK agora é carregado por `import()` nativo (caminho absoluto resolvido com `require.resolve`), e o `smoke` do CI cobre esse caso.
- `server.ts` não inicia mais ao ser importado; `lint`/`format` com glob que não expandia subpastas.

### Novidades
- Persistência em JSON com gravação atômica, e segredo de assinatura persistente (`secret.key`, 0600).
- Usuários, progresso, XP, ranks, streak e 8 conquistas.
- `submit_challenge` (avaliação por requisitos), `enroll`, `complete_module`, `get_progress`, `recommend_next`, `get_learning_path`, `search_content`, `revoke_certificate`, `list_certificates`, `delete_user_data`.
- Certificados com base `verified`/`self-declared` e modo estrito (`GEO_STRICT_CERTIFICATES`).
- Trilhas TypeScript e DevOps; níveis avançados para Node.js e Python; 21 desafios (antes 10), agora em `challenges.json`.
- Catálogo com módulos estruturados (id, nível, horas, tópicos, pré-requisitos) e validação na inicialização; aliases e sugestões de correção.
- MCP resources (`geo://trails…`), prompts e *annotations* nas ferramentas.
- CLI: `verify <código>`, `--help`, `--version`.
- Docker com volume de dados, CI (Node 18/20/22) e Dependabot; `npm run smoke`.

### Mudanças que podem afetar integrações
- O campo `modules` de `get_trail` continua sendo a lista de nomes; os detalhes estão em `moduleDetails`.
- Node.js e Python passam a ter o nível `avancado`; `list_technologies` retorna também `trails`.
- `verify_certificate` para um código inexistente deixa de ser erro e retorna `status: "not_found"`.
- `issue_certificate` é idempotente (retorna o certificado existente com `alreadyIssued: true`).
- Removida a dependência `dotenv` (não era usada); configuração apenas por variáveis de ambiente.
