# Especificacao do produto SenkoLib

## 1. Objetivo

O SenkoLib e uma aplicacao web colaborativa para catalogar, localizar,
visualizar, copiar e manter blocos de HTML e CSS. O produto reune Biblioteca,
Colecoes e ferramentas auxiliares em uma interface unica, sem fazer uma area
depender das regras internas de outra.

Esta especificacao responde quatro perguntas:

1. O que o produto oferece ao usuario.
2. Quem pode executar cada acao.
3. Qual comportamento e obrigatorio em sucesso, conflito e falha.
4. Onde um desenvolvedor deve implementar cada mudanca.

## 2. Fonte de verdade

O Firestore e a fonte principal e editavel. O navegador nao envia alteracoes a
cada tecla: formularios mantem um rascunho local e somente o comando Salvar
inicia uma transacao. Depois do commit, listeners em tempo real entregam o novo
documento para todos os clientes autorizados.

O snapshot em `backup/latest/` e a fonte publica de contingencia. Ele
contem somente o estado do ultimo backup concluido, e nunca aceita edicao. Esse
snapshot e reconstruido pelo fluxo global de backup para GitHub.

O manifesto global nao carrega dados internos. Cada feature possui
`backup/latest/{feature}/manifest.js` e `data.js`, carregados pelo proprio
`register.js`. Um snapshot ausente deixa somente sua feature indisponivel e nao
altera o fallback das demais.

Nao existe terceira fonte de dados. Arquivos JavaScript individuais nao sao
banco, e o GitHub nao participa de criar, editar ou excluir conteudo.

## 3. Areas do produto

### Biblioteca

- lista layouts independentes;
- pesquisa por nome, ID e tags;
- abre preview isolado;
- copia HTML, CSS ou o conjunto completo;
- baixa o rascunho de um layout ou variacao como arquivo com o bloco `style` seguido pelo HTML;
- copia e edita o template compartilhado do botao HTML Basico;
- cria e edita layouts;
- cria e edita variacoes ligadas a um layout;
- exclui layouts e variacoes;
- mostra alteracoes remotas no editor aberto.
- o modal de layout usa cabecalho sem subtitulo, Nome menor a esquerda e Tags
  maior a direita; a barra ordena Historico de alteracoes, Salvar, Copiar HTML,
  Copiar CSS, Excluir, download e fechar. O preview usa controles centralizados
  e paineis compactos.
- historico individual por layout e variacao: registro de criacao, descricao
  obrigatoria antes de confirmar cada atualizacao real e CalVer diario no
  horario de Sao Paulo (UTC-03). Sem mudanca real nao ha modal nem versao nova.
  X fecha so o registro e preserva o editor; sucesso fecha ambos. Falhas mantem
  codigo e descricao. Os modais superiores bloqueiam o inferior e retêm foco.
  Apenas a caixa interna do historico rola; os registros sao ordenados do mais
  recente ao mais antigo. Originais sao imutaveis para todos os cargos.
  Proprietarios podem corrigir apenas a descricao exibida pelo lapis do
  historico, sem alterar o original. Admin/editor registram novas atualizacoes,
  mas nao corrigem registros anteriores. O modo publico nao permite correcao.
  O campo de registro ocupa toda a caixa interna. Orientacao fica abaixo do
  titulo, sem rotulo adicional. O prefixo YYYY-MM-DD - e gerado no fuso de
  Sao Paulo e protegido contra alteracao, inclusive ao apagar ou colar texto.
  A criacao abre o mesmo fluxo com Criacao da secao como frase inicial editavel.
- oferece **Mais informações** em cada card: prévia do layout à esquerda e
  análise de leitura à direita, com nome descritivo, estrutura principal,
  explicação, finalidade, motivo, uso, limitações e tags;
- permite que somente admin e owner editem a análise em um formulário no modal.
  A edição oferece modos Manual e Código. No modo Código, um JSON opcional com
  chaves em português preenche os campos existentes ao clicar em **Preencher
  campos**. O formulário volta ao modo Manual para revisão; campos ausentes
  mantêm seus valores e JSON inválido não altera nenhum campo.
  O salvamento é explícito, versionado e ligado ao ID do layout. Se o Firestore
  recusar a gravação, o formulário mantém o rascunho e explica como conferir o
  cargo da conta e as regras implantadas.

### Colecoes

- agrupa conjuntos de layouts por colecao;
- organiza colecoes em grupos nomeados e coloridos;
- cria, edita e exclui grupos vazios;
- cria, edita e exclui colecoes;
- cria, edita e exclui layouts internos;
- pesquisa colecoes e abre previews completos.

### Notas da equipe

- organiza referencias operacionais em secoes e paginas;
- cria e exclui secoes, incluindo suas paginas vinculadas;
- cria, edita, copia e exclui paginas;
- usa versao otimista e reserva de nomes por secao;
- recebe alteracoes ja salvas em tempo real no modo Firebase;
- permanece consultavel no ultimo snapshot publico em modo somente leitura.

### Ferramentas globais

- Criacao rapida inicia fluxos sem exigir navegacao manual ate a feature;
- Acessos administra solicitacoes e cargos;
- Backup no GitHub publica o ultimo estado completo do Firebase;
- Senko Guide explica produto, arquitetura e manutencao;
- Sessao mostra a conta atual e oferece saida;
- Status informa Firebase disponivel, degradado ou indisponivel.

## 4. Cargos

| Acao | Owner | Admin | Editor | Visitante |
|---|---:|---:|---:|---:|
| Ver dados Firebase | sim | sim | sim | nao |
| Criar, editar e excluir conteudo | sim | sim | sim | nao |
| Aprovar novo editor | sim | sim | nao | nao |
| Aprovar novo admin | sim | nao | nao | nao |
| Promover ou remover owner | sim | nao | nao | nao |
| Gerenciar qualquer cargo | sim | limitado | nao | nao |
| Fazer backup no GitHub | sim | sim | sim | nao |
| Editar análise de layout da Biblioteca | sim | sim | nao | nao |
| Ver snapshot publico | sim | sim | sim | sim |

O cargo do Console Firebase e diferente do cargo dentro do SenkoLib. Permissao
IAM para administrar o projeto Google nao cria automaticamente um documento de
membro no workspace. O produto autoriza pelo documento
`workspaces/{workspaceId}/members/{uid}`.

## 5. Fluxo de salvamento

1. O usuario abre um editor e recebe a revisao ou `version` atual.
2. Alteracoes ficam apenas no estado do editor.
3. Ao salvar, o controller envia dados e a base de concorrencia correspondente.
4. Uma transacao le membro, recurso, reserva de nome e item pai quando houver.
5. A transacao recusa nome duplicado, revisao ou versao desatualizada.
6. Em sucesso, documento, reserva, `dataVersion` e revisao quando aplicavel
   mudam juntos.
7. Listeners atualizam os clientes conectados.
8. O comportamento do editor diante da versao remota segue seu contrato de
   protecao de rascunho.

Layouts e variacoes com HTML/CSS usam `currentRevisionId` e enviam
`baseRevisionId`; cada save cria uma revisao imutavel.

Na Biblioteca, cada revisao nova guarda tambem `description`, `calver`,
`historyDay` (YYYYMMDD) e `historySequence` (0 no primeiro registro do dia).
O recurso guarda os tres campos de versao para calcular o proximo contador
na transacao. O cliente propoe a data e as Rules conferem o dia com
`request.time` em UTC-03, assim um relogio errado nao grava uma data falsa.
Uma corrida nao refaz o save sobre a base nova: recusa o segundo save e
preserva seu rascunho. Revisoes antigas continuam legadas, sem migracao
destrutiva ou descricao fabricada. Colecoes mantem o contrato anterior.

Salvamentos e correcoes do historico da Biblioteca verificam a sessao atual
sem aguardar uma autorizacao futura. A espera por confirmacao tem limite de
30 segundos; falha devolve os controles e preserva codigo e descricao, sem
declarar sucesso. O usuario deve conferir o historico antes de repetir porque
um commit ja enviado pode concluir tardiamente. Tentativas transacionais
iniciadas ou retomadas apos o prazo nao gravam; um timeout nao cancela um
commit que ja foi enviado. O frontend nunca repete o save automaticamente.

O historico publico e o resumo do ultimo backup, sem UID, nome do autor ou
HTML/CSS antigos. Registros completos continuam no snapshot tecnico. Ao
excluir uma secao inteira, a limpeza existente remove tambem suas revisoes;
nao existe exclusao individual de registro. Correcoes administrativas mantem
`description` intacta e guardam `descriptionCorrection`, versao otimista,
horario e autor separados. Essa correcao incrementa `dataVersion` junto com
a revisao corrigida, mas nao cria novo CalVer nem muda HTML/CSS.

O HTML Basico e um singleton versionado, nao um layout com revisoes. O editor
envia `expectedVersion`; o primeiro salvamento cria o documento e os seguintes
incrementam `version` e `dataVersion` na mesma transacao.

Secoes e paginas de Notas usam `expectedVersion`, reserva de nome e incremento
de `dataVersion`, mas nao criam revisoes imutaveis. O titulo da pagina e unico
dentro da secao. O GitHub recebe as notas somente quando o backup global e
acionado.

Em Notas, digitar nao escreve cada tecla nem transmite o rascunho. Somente o
documento confirmado por **Salvar** chega aos listeners de outras pessoas.

A análise da Biblioteca pertence ao documento filho `analysis/current` de cada
layout. Uma projeção sem autoria em `publicAnalysis/current` permite a todos os
usuários ler a versão atual no modal, inclusive em modo público. O backup
continua como fallback de leitura. A análise tem `version` própria e não cria
revisão do HTML/CSS. Somente admin e owner podem salvá-la. Uma edição
concorrente é recusada sem descartar o formulário local.

## 6. Concorrencia

O produto usa controle otimista. Nao existe bloqueio que impeça duas pessoas de
abrirem o mesmo layout. Existe comparacao de revisao no salvamento.

- Se ninguem salvou depois da abertura, a transacao conclui.
- Se outra pessoa salvou, a transacao retorna conflito.
- A tela explica que existe versao mais nova.
- O listener pode atualizar o preview e os dados remotos visiveis.
- Editores com protecao de rascunho devem preserva-lo e avisar sobre a versao
  remota.

Limite atual de Notas: o controle transacional recusa um save atrasado, mas um
snapshot remoto pode recarregar o editor e substituir visualmente um rascunho
ainda nao salvo. A protecao desse rascunho antes de aplicar `replaceData()` e
uma melhoria pendente e nao deve ser descrita como garantia pronta.

## 7. Exclusao

Exclusoes sao diretas e confirmadas pela interface. O fluxo remove tambem
subdocumentos, revisoes e reservas de nome que pertencem ao recurso. Um grupo
de Colecoes so pode ser excluido quando nao possui colecoes associadas.

## 8. Backup e contingencia

O backup e manual. Qualquer membro autorizado pode abrir a ferramenta global,
informar um token pessoal com acesso ao repositorio e publicar um snapshot.

Um backup bem-sucedido deve:

- ler um estado coerente do Firestore;
- gerar manifestos e payloads de leitura publica;
- gravar o snapshot tecnico para restauracao;
- gravar o bundle estatico usado no site;
- criar um unico commit identificavel;
- nunca colocar o token no commit;
- informar erro de rede, permissao ou limite da API com mensagem curta.

## 9. Estados de disponibilidade

### Firebase disponivel

O usuario autorizado le e edita em tempo real. O snapshot nao substitui os
listeners enquanto a sessao esta saudavel.

### Firebase degradado

O shell mostra o estado do servico. Uma operacao que falhar permanece falha;
ela nao deve ser convertida silenciosamente em edicao local.

Falhas exclusivas de uma feature, como `permission-denied` em listeners de
Notas, usam escopo local: somente a feature mostra o erro e usa seu fallback.
As outras continuam no modo Firebase quando seus proprios listeners estao
saudaveis.

### Firebase indisponivel

O aplicativo usa o snapshot estatico quando ele existe. A interface fica em
somente leitura e identifica essa condicao. A ultima copia publicada continua
visivel, mas pode estar atrasada em relacao ao banco.

### Sem Firebase e sem snapshot

A feature abre vazia e mostra falha de fonte. Ela nao procura arquivos ocultos
ou dados codificados dentro de controladores.

## 10. Requisitos nao funcionais

- abrir por GitHub Pages ou servidor HTTP simples;
- nao exigir bundler para executar o frontend;
- manter recursos de uma feature dentro da propria pasta;
- carregar features sob demanda;
- nunca expor segredo administrativo no navegador;
- manter regras Firebase versionadas e testadas;
- permitir que um dev júnior encontre dono, fluxo e teste de cada comportamento;
- atualizar codigo, Guia e documentacao na mesma entrega.

## 11. Confirmacao para novas criacoes

Antes de criar nova feature, tool, area de produto, tipo persistente,
integracao ou fluxo de dados, uma AI deve informar o dono, a pasta e a
persistencia proposta e perguntar se o usuario deseja prosseguir. A execucao
comeca somente depois de resposta afirmativa, mesmo quando o pedido inicial ja
usa criar, implementar ou adicionar. A pausa so e dispensada quando o usuario
manda explicitamente prosseguir sem perguntar.

Por padrao, qualquer nova area editavel repete o contrato de Biblioteca,
Colecoes e Notas: Firestore e a fonte editavel, `backup/latest/` e o fallback
somente leitura e o botao global produz um unico commit no GitHub. Excecoes
precisam ser apresentadas e autorizadas antes da implementacao.

## 12. Criterio de pronto

Uma mudanca so esta pronta quando comportamento, estado de erro, permissao,
documentacao e testes relevantes concordam. Se a explicacao ensinaria algo
diferente do codigo, a entrega esta incompleta.
