# Modelo de dados Firebase

## Convencoes

- O workspace atual e `senkolib`.
- IDs tecnicos nao sao nomes de exibicao.
- IDs novos de layouts, variantes e colecoes sao gerados pelo Firestore.
- IDs de secoes e paginas de Notas recebem sufixo aleatorio no rascunho local
  para evitar colisao antes do primeiro salvamento.
- O ID de grupo e fornecido pela feature e validado pelo cliente e regras.
- Datas de escrita usam `serverTimestamp()`.
- Membros escrevem pelo SDK Web dentro de transacoes.
- `firebase/firestore.rules` valida identidade, campos, versoes e limites.
- `nameKey` e uma versao normalizada do nome usada para ordenacao e unicidade.

## Arvore do Firestore

```text
workspaces/{workspaceId}
|-- members/{uid}
|-- accessRequests/{uid}
|-- memberEvents/{eventId}
|-- groups/{groupId}
|-- settings/copyBase
|-- bibliotecaLayouts/{layoutId}
|   |-- revisions/{revisionId}
|   |-- analysis/current
|   |-- publicAnalysis/current
|   `-- variants/{variantId}
|       `-- revisions/{revisionId}
|-- collections/{collectionId}
|   `-- layouts/{layoutId}
|       `-- revisions/{revisionId}
|-- teamNoteSections/{sectionId}
|   `-- pages/{pageId}
|-- nameReservations/{hash}
`-- exports/{exportId}
```

## Documento do workspace

Caminho: `workspaces/{workspaceId}`

| Campo | Tipo | Uso |
| --- | --- | --- |
| `name` | string | Nome administrativo do workspace |
| `schemaVersion` | number | Versao do modelo importado |
| `dataVersion` | number | Incrementado em cada alteracao de conteudo |
| `updatedAt` | timestamp | Ultima alteracao |
| `updatedBy` | string | UID da ultima pessoa que alterou |
| `lastGithubExportVersion` | number | `dataVersion` do ultimo backup concluido |
| `lastGithubExportAt` | timestamp | Horario do ultimo backup concluido |
| `lastGithubCommitSha` | string | Commit criado no GitHub |

Campos `migratedAt`, `migrationCounts` e `migrationWarnings` sao adicionados
pela importacao inicial.

A restauracao registra `restoreStatus`, `restoreStartedAt`, `restoredAt`,
`restoreSource`, `restoredFromWorkspace`, `restoredFromExportedAt` e
`restoreCounts`. Em falha, registra `restoreError`. Membros e exports nao fazem
parte do conteudo substituido pela ferramenta.

## Membros

Caminho: `workspaces/{workspaceId}/members/{uid}`

| Campo | Tipo | Uso |
| --- | --- | --- |
| `uid` | string | UID do Firebase Authentication |
| `email` | string | Identificacao administrativa |
| `displayName` | string | Nome mostrado na interface |
| `role` | string | `owner`, `admin` ou `editor` |
| `joinedAt` | timestamp | Entrada no workspace |
| `updatedAt` / `updatedBy` | timestamp/string | Ultima mudanca administrativa |

A existencia do documento libera o CRUD de conteudo. `role` controla somente
governanca de pessoas: proprietarios gerenciam todos os cargos, admins gerenciam
editores e editores nao acessam a feature administrativa.

## Solicitacoes de acesso

Caminho: `workspaces/{workspaceId}/accessRequests/{uid}`

Quando uma conta Google autentica, mas ainda nao existe em `members`, o
navegador registra `uid`, `email`, `displayName`, `status: pending`,
`attemptCount`, `firstAttemptAt` e `lastAttemptAt`. Uma revisao adiciona
`reviewedAt`, `reviewedBy` e `reviewedRole`. A conta pode ler e atualizar
somente o proprio documento; nao pode listar outras solicitacoes. O Console do
Firebase continua capaz de listar os documentos para administracao do projeto.

Tokens, senhas e credenciais nao sao registrados. A colecao tambem nao entra
nos backups publicos ou tecnicos do GitHub.

## Atividade de membros

Caminho: `workspaces/{workspaceId}/memberEvents/{eventId}`

Registra `approve`, `reject`, `role-change` e `remove`, com alvo, cargo, ator e
horario. Somente proprietarios e admins podem criar ou listar eventos. Eventos
nao podem ser alterados ou excluidos pelo frontend e nao entram no backup.

## Grupos

Caminho: `workspaces/{workspaceId}/groups/{groupId}`

Campos principais: `id`, `workspaceId`, `name`, `nameKey`, `color`, `version`,
`createdAt`, `createdBy`, `updatedAt`, `updatedBy` e `updatedByName`.

`color` deve estar no formato `#rrggbb`. Grupos vazios continuam existindo. A
transacao confirma que `groupId` existe antes de salvar uma colecao.

O importador cria grupos com modelo completo e reserva de nome. O cliente
`deleteGroup` consulta colecoes e permite excluir somente grupos vazios.
Colecoes nunca sao apagadas junto do grupo. Como todos os membros atuais sao
editores confiaveis, esta verificacao de uso e uma regra de aplicacao, nao uma
consulta que Security Rules consigam repetir.

## HTML Basico da Biblioteca

Caminho: `workspaces/{workspaceId}/settings/copyBase`

Documento singleton com `id: copyBase`, `kind: copyBaseTemplate`,
`workspaceId`, `html`, `version`, campos de criacao e campos de atualizacao.
`html` deve ser nao vazio e ter no maximo 750.000 caracteres. O documento nao
precisa existir antes do uso: enquanto ausente, a Biblioteca usa o template
local; o primeiro salvamento cria a versao 1. Salvamentos seguintes exigem a
versao aberta pelo editor e recusam concorrencia atrasada com `aborted`.

O singleton entra no backup tecnico, na restauracao e no payload publico da
Biblioteca. Ele nao usa reserva de nome nem subcolecao de revisoes.

## Layout da Biblioteca

Caminho: `workspaces/{workspaceId}/bibliotecaLayouts/{layoutId}`

| Campo | Tipo | Uso |
| --- | --- | --- |
| `id` | string | ID tecnico atual |
| `kind` | string | Sempre `libraryLayout` |
| `name` / `nameKey` | string | Exibicao e unicidade |
| `tags` | string[] | Ate 40 tags de 80 caracteres |
| `html` | string | Ate 750.000 caracteres |
| `css` | string | Ate 250.000 caracteres |
| `currentRevisionId` | string | Revisao exigida no proximo save |
| `version` | number | Contador informativo de saves |
| `calver` | string | Versao atual: YYYY.MM.DD ou YYYY.MM.DD.N |
| `historyDay` | integer | Dia atual do historico em YYYYMMDD, horario UTC-03 |
| `historySequence` | integer | 0 no primeiro registro do dia, depois 1, 2... |
| `createdAt` / `createdBy` | timestamp/string | Auditoria de criacao |
| `updatedAt` / `updatedBy` | timestamp/string | Auditoria de alteracao |
| `updatedByName` | string | Nome mostrado no aviso ao vivo |

## Análise do layout da Biblioteca

Caminho: `workspaces/{workspaceId}/bibliotecaLayouts/{layoutId}/analysis/current`.
O ID técnico do layout é o vínculo; renomear o layout não move a análise.

O documento tem `id: current`, `kind: libraryAnalysis`, `workspaceId`,
`layoutId`, `descriptiveName` (2 a 160 caracteres), `mainStructure` (até 500),
`whatIsIt`, `purpose`, `rationale`, `whenToUse` e `limitations` (até 10.000
caracteres cada), `tags` (até 40), `version` e campos de criação/atualização.
As tags são próprias da análise e não alteram as tags do layout.

Membros podem ler. Somente `owner` e `admin` criam ou atualizam; a transação
confere o layout pai, compara `expectedVersion` e incrementa
`workspace.dataVersion`. A análise não cria revisão do HTML/CSS. Na exclusão
do layout, o documento filho é removido antes do pai. O backup técnico inclui
o documento; o bundle público leva só os campos de apresentação e a versão.

Uma projeção pública em
`workspaces/{workspaceId}/bibliotecaLayouts/{layoutId}/publicAnalysis/current`
contém somente `id`, `kind: publicLibraryAnalysis`, `workspaceId`, `layoutId`,
os sete campos descritivos, `tags` e `version`. Qualquer usuário pode ler esse
documento diretamente do Firestore. A transação de admin/owner atualiza os dois
documentos juntos; as regras exigem conteúdo correspondente. O documento
privado mantém autoria e leitura restrita aos membros. Na exclusão, ambos os
filhos são removidos. A restauração deriva a projeção do snapshot técnico.

## Variacao da Biblioteca

Caminho:
`workspaces/{workspaceId}/bibliotecaLayouts/{layoutId}/variants/{variantId}`

Usa os mesmos campos do layout, com estas diferencas:

- `kind` e `libraryVariant`.
- `parentId` contem o ID do layout pai.
- A transacao e as regras recusam salvar se o layout pai nao existir.
- A unicidade do nome vale somente dentro do layout pai.

## Colecao

Caminho: `workspaces/{workspaceId}/collections/{collectionId}`

Campos principais: `id`, `workspaceId`, `name`, `nameKey`,
`groupId`, `tags`, `version`, campos de criacao e campos de atualizacao.

Colecoes nao possuem revisoes imutaveis porque guardam apenas metadados. A
concorrencia e controlada pelo campo `version`.

## Layout interno de colecao

Caminho:
`workspaces/{workspaceId}/collections/{collectionId}/layouts/{layoutId}`

Usa o modelo de conteudo versionado. `kind` e `collectionLayout`, `parentId` e
`collectionId` apontam para a colecao pai. A unicidade do nome vale somente
dentro dessa colecao.

## Revisoes

Caminho: `{recursoVersionado}/revisions/{revisionId}`

Cada save cria um documento novo com `revisionId`, `resourceId`, `workspaceId`,
`kind`, `name`, `tags`, `html`, `css`, `baseRevisionId`, `createdAt`,
`createdBy` e `createdByName`.

Revisoes podem ser criadas somente junto de uma nova `currentRevisionId` e nao
podem ser editadas. A exclusao em duas fases remove revisoes e filhos por lotes
de ate 400 referencias.

Nas novas revisoes de Biblioteca/variacoes, adicionam-se `calver`, `historyDay`,
`historySequence` e `description` (1 a 2.000 caracteres apos trim). A criacao
oferece `Criacao da secao` com acentos como frase inicial editavel. Atualizacoes precisam
de descricao fornecida no modal; a infraestrutura recusa descricao em branco.
O dia e o contador sao calculados dentro da transacao com base no recurso.
As Rules conferem UTC-03 a partir de request.time, incremento correto,
conteudo correspondente e existencia atomica da revisao nova. Nenhum save
sem mudanca de nome/tags/HTML/CSS pode criar revisao na Biblioteca.

Registros legados sem esses campos continuam legiveis e nao sao reescritos.
O primeiro save novo inicia o contador do dia. O snapshot publico adiciona
`biblioteca.history`, indexado por JSON.stringify([layoutId]) ou
JSON.stringify([layoutId, variantId]); cada resumo leva apenas `id`, `calver`,
`description`, `createdAt`, `legacy` e `corrected`. Autoria e codigo antigo ficam de fora.
Esses campos nao se aplicam a revisoes de layouts internos de Colecoes.

Proprietarios podem corrigir a apresentacao de uma descricao, inclusive de um
registro legado, pelo writer `correctLibraryHistory`. A revisao original nunca
e reescrita: mudam somente `descriptionCorrection` (1 a 2.000 caracteres),
`descriptionCorrectionVersion` (+1), `descriptionCorrectedAt` (serverTimestamp)
e `descriptionCorrectedBy` (UID owner). A transacao confere membro, recurso,
revisao e versao de correcao; incrementa dataVersion na mesma operacao. Rules
permitem esses quatro campos somente a owner e recusam qualquer modificacao
da descricao, data, autor, codigo ou CalVer originais. O resumo publico mostra
a correcao vigente com corrected=true, sem metadados administrativos.

O prefixo YYYY-MM-DD - e de apresentacao, derivado da data original; nao e
digitado nem enviado como parte de description/descriptionCorrection. Novos
registros usam o dia validado no commit; corrigir uma descricao mantem sua data.

## Notas da equipe

Caminho da secao:
`workspaces/{workspaceId}/teamNoteSections/{sectionId}`

Campos: `id`, `workspaceId`, `name`, `nameKey`, `order`, `version` e campos de
criacao e atualizacao. A unicidade usa o escopo `team-note-sections`. A
infraestrutura e as regras aceitam nomes de 2 a 160 caracteres; a interface
atual limita o campo de secao a 80.

Caminho da pagina:
`workspaces/{workspaceId}/teamNoteSections/{sectionId}/pages/{pageId}`

Campos: `id`, `workspaceId`, `sectionId`, `name`, `nameKey`, `content`,
`version` e campos de criacao e atualizacao. `name` e o titulo mostrado na
tela; a unicidade usa `team-note-pages:{sectionId}`. O conteudo aceita ate
750.000 caracteres. A infraestrutura e as regras aceitam titulos de 2 a 160
caracteres; a interface atual limita o campo a 140.

Notas usam versao otimista, mas nao revisoes imutaveis. Excluir uma secao marca
o pai como `deleting`, remove paginas e reservas por lotes e so entao remove a
secao. Todas as mutacoes incrementam `workspace.dataVersion` uma vez.

Digitar altera apenas o estado local da interface. O documento e a reserva sao
gravados quando a pessoa clica em **Salvar**; listeners distribuem somente
essa versao confirmada.

## Reservas de nome

Caminho: `workspaces/{workspaceId}/nameReservations/{sha256}`

O ID e SHA-256 de `escopo:nameKey`. O documento guarda `scope`, `name`,
`nameKey`, `resourcePath` e `updatedAt`.

Reservas evitam nomes duplicados de forma atomica, inclusive quando duas
pessoas tentam criar o mesmo nome ao mesmo tempo.

## Historico de exportacoes

Caminho: `workspaces/{workspaceId}/exports/{exportId}`

Estados conhecidos:

- `running`: exportacao iniciada.
- `completed`: commit criado; inclui SHA, URL e quantidade de arquivos.
- `failed`: inclui uma mensagem de erro limitada a 1.000 caracteres.

O navegador so pode atualizar o job que ele mesmo iniciou. Jobs e membros nao
entram no snapshot GitHub.

## Realtime Database

```text
presenceAccess/{workspaceId}/{uid} = true
memberManagers/{workspaceId}/{uid} = "owner" | "admin"

presence/{workspaceId}/{resourceType}/{resourceId}/{uid}/{sessionId}
  displayName: string
  photoURL: string
  joinedAt: server timestamp
```

`memberManagers` autoriza a tela administrativa a sincronizar
`presenceAccess`. Proprietarios sincronizam qualquer membro; admins somente
editores. O usuario escreve apenas suas proprias sessoes de presenca.

Tipos atuais de recurso:

- `biblioteca-layout`
- `biblioteca-variant`
- `collection-layout`

## Storage

O SDK e o emulador de Storage estao conectados, mas nenhuma feature atual envia
arquivos. As regras permitem leitura de membro em `workspaces/{workspaceId}` e
bloqueiam escrita. Qualquer uso futuro precisa definir metadados, limites,
validacao backend, ciclo de exclusao e estrategia de backup antes de liberar
escrita.
