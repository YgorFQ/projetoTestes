# Plano de testes

## Bateria rapida

```powershell
npm run test:structure
npm run test:asset-versioning
npm run test:access-modal
npm run test:static-backup
npm run test:static-independence
npm run test:library-analysis-editor
npm run test:library-history
npm run test:copy-base-editor
npm run test:firebase-health
npm run test:faq-prototype
npm run test:team-notes
npm run scripts:check
```

## Regras Firestore

Com o emulador ativo:

```powershell
$env:FIRESTORE_EMULATOR_HOST='127.0.0.1:8080'
$env:GCLOUD_PROJECT='senkolib-rules-test'
node tests/firestore-client-writes.test.js
```

Cenarios obrigatorios:

- membro cria layout valido;
- visitante e recusado;
- schema com campo inesperado e recusado;
- nome reservado impede duplicata;
- versao atrasada e recusada;
- HTML Basico cria o singleton, incrementa a versao e recusa conflito;
- documento, revisao, reserva e dataVersion mudam juntos;
- admin e owner salvam a analise de um layout; editor e visitante nao escrevem;
- membro e visitante leem `publicAnalysis/current` atualizado; visitante nao le `analysis/current`;
- version atrasada da analise e recusada sem sobrescrever o Firestore;
- excluir layout remove `analysis/current` e `publicAnalysis/current`;
- owner/admin/editor mantem conteudo;
- regras administrativas respeitam cargos.
- membro cria secao e pagina de Notas;
- titulo duplicado na mesma secao e recusado;
- versao atrasada de pagina e recusada;
- visitante nao le nem altera Notas;
- excluir secao permite remover as paginas vinculadas.

## Regras Realtime Database

```powershell
$env:FIREBASE_DATABASE_EMULATOR_HOST='127.0.0.1:9000'
$env:GCLOUD_PROJECT='senkolib-database-rules-test'
node tests/database-member-management.test.js
```

Validar presenca propria, leitura por membro, bloqueio de visitante, owner,
admin e tentativa de promover owner sem permissao.

## Smoke test de Biblioteca

### Historico de atualizacoes

- Executar `node tests/library-history-rules.test.js` com Firestore Emulator
  em 127.0.0.1:8080. Cobre criacao automatica, ausencia de mudanca, descricao
  em branco, concorrencia, CalVer adulterado, contador/data/autoria incorretos,
  revisao ausente, conteudo divergente, imutabilidade para owner/admin/editor,
  visitante bloqueado, contador independente das variacoes e reinicio diario.
- Abrir Historico: lista decrescente, legado identificado, icone administrativo
  habilitado somente para owner no Firebase. Owner corrige descricoes e
  confirma por linha; descricao/data/versao/codigo originais permanecem iguais.
  Admin/editor nao corrigem registros antigos nem pelo SDK diretamente.
  Fechamento restaura foco e so a caixa interna rola.
- Campo de registro ocupa toda a caixa; orientacao fica abaixo do titulo,
  sem rotulo adicional. Ctrl+A, apagar, colar e editar nao removem o prefixo
  YYYY-MM-DD -. O prefixo sozinho nao conta como descricao valida.
- Criacao abre Registrar criacao com data protegida e Criacao da secao editavel;
  owner/admin/editor conseguem criar com texto personalizado e salvar atualizacoes.
- Salvar sem mudanca nao abre modal. Alterar nome/tags/HTML/CSS abre registro;
  descricao obrigatoria; X/Escape preserva editor e nao salva. Check confirma
  uma vez, desabilita controles e fecha ambos somente em sucesso.
- Simular conflito/permissao/rede: codigo e descricao continuam preenchidos.
- `node tests/library-write-deadline.test.js`: segundo save depois de cinco
  minutos, sessao perdida sem espera por login, SDK/leitura pendente, prazo de
  30 segundos, retry tardio recusado, nova tentativa apos recuperar conexao e
  commit tardio sem duplicar registro com revisao-base antiga.
  O teste executa tambem o controller real do modal com uma escrita pendente:
  confirma bloqueio inicial, liberacao de campo/check/X ao vencer prazo,
  descricao preservada, modal ainda aberto e sucesso depois da recuperacao.
- Rede que nao resolve a Promise: apos o prazo, modal libera campo, confirmacao
  e X, preservando CSS e descricao. Nao mostrar sucesso nem fechar os modais;
  a mensagem orienta conferir o historico por possivel commit ja enviado.
- Durante modal superior, editor e pagina ficam inert; Tab/Shift+Tab ficam no
  modal e o foco retorna ao acionador ao cancelar. Validar claro/escuro/mobile.
- Modo static mostra somente resumo do ultimo backup; nao permite save.
- `test:static-backup` confere que o resumo nao revela UID/autoria/codigo antigo;
  `test:restore-emulator` restaura revisoes e contadores CalVer em workspace
  descartavel. Testes locais nao substituem publicar Rules antes do frontend.

### Demais fluxos

- abre e mostra contagem;
- pesquisa por nome e tag;
- preview renderiza;
- copiar HTML/CSS funciona;
- baixar HTML combina somente o bloco `style` e o HTML, nessa ordem, sem salvar no Firebase;
- botao de editar HTML Basico abre o modal e carrega o valor atual;
- primeiro save cria `settings/copyBase` e o seguinte atualiza por versao;
- conflito preserva o rascunho e o modo estatico bloqueia o save;
- cria layout;
- edita layout;
- cria e edita variacao;
- exclui variacao e layout;
- nomes equivalentes sao recusados;
- ID tecnico nao e campo editavel;
- outro navegador recebe a mudanca.
- cada card mostra o botao circular "i" no canto superior esquerdo; clicar nele
  abre a analise, sem abrir o editor normal do layout;
- o modal mostra preview isolado a esquerda e campos de leitura a direita;
- admin/owner edita os sete campos e as tags, salva e ve a leitura atualizada;
- os modos Manual e Código alternam sem perder o rascunho; JSON completo ou
  parcial preenche apenas as chaves fornecidas e retorna ao modo Manual;
- JSON inválido, chave desconhecida ou tipo incorreto mostra erro sem alterar
  os campos; o código colado não salva automaticamente no Firebase;
- erro de permissao no save explica a necessidade de acesso e regras publicadas,
  mantendo o formulario preenchido;
- editor e modo static nao mostram o comando de edicao;
- rascunho com mudanca remota fica no formulario e o save atrasado e recusado;
- em largura pequena o preview fica acima da analise;

## Smoke test de Colecoes

- abre e mostra grupos/colecoes;
- cria grupo;
- cria colecao no grupo;
- cria layout interno;
- edita layout completo;
- grupo vazio pode ser excluido;
- grupo em uso nao pode ser excluido;
- exclusao remove reservas relacionadas;
- outro navegador recebe a mudanca.

## Acessos

- conta desconhecida gera pendencia;
- owner aprova editor, admin ou owner;
- admin aprova editor/admin, nunca owner;
- editor nao abre gestao;
- rebaixamento e remocao respeitam limites;
- evento mostra ator, alvo, cargo e horario;
- modal fecha por botao, fundo e Escape;
- foco volta ao trigger.

## Concorrencia

Abra o mesmo item em dois navegadores. Salve no primeiro e tente salvar no
segundo. Esperado: segundo recebe conflito, rascunho fica recuperavel e o dado
do primeiro permanece no Firestore.

Para Notas, separe duas verificacoes: a transacao deve recusar
`expectedVersion` antigo, mas a preservacao visual de um rascunho quando chega
um snapshot remoto ainda e uma limitacao conhecida. Nao marque essa segunda
garantia como aprovada enquanto `replaceData()` continuar recarregando o
editor sem comparar `dirty`.

## Modo estatico

- Firebase indisponivel usa snapshot;
- badge informa somente leitura;
- criar, editar e excluir ficam bloqueados;
- pesquisa, preview e copia continuam;
- nenhuma feature tenta carregar fonte adicional;
- retirar o payload de uma feature nao afeta o fallback das outras;
- sem snapshot, estado vazio e visivel.

## Backup

- token nao aparece em payload gerado;
- um commit contem snapshot tecnico e publico;
- manifestos possuem contagens coerentes;
- analises entram no snapshot tecnico, no payload publico da Biblioteca e na
  restauracao ligadas ao ID do layout, sem autoria no payload publico;
- mudanca de dataVersion durante exportacao causa nova tentativa;
- erro 401/403/404/rede possui mensagem util;
- falha do GitHub nao altera Firestore.

## Responsividade e acessibilidade

Teste desktop e mobile:

- menu nao sobrepoe criacao rapida;
- modais cabem na altura e rolam internamente;
- texto nao vaza de botoes;
- foco e visivel;
- Escape fecha overlays permitidos;
- labels e nomes acessiveis existem;
- tema claro e escuro mantem contraste.

## Prototipo Teste - FAQ multissite

- entrada aceita pares `<q>/<a>` e `<h3>/<p>`;
- importacao acrescenta perguntas somente ao site selecionado;
- edicao, inclusao e exclusao atualizam preview e codigo final;
- canonical eFacil, Martins e desconhecido mostram a versao correta;
- Entrada, Perguntas, Simular e Codigo alternam uma unica area principal por vez;
- a janela nao cria rolagem horizontal e o painel lateral de redirecionamentos nao existe;
- preview nao navega ao clicar nos links presentes nas respostas;
- entrega copiada contem somente HTML e CSS;
- tema claro e escuro preservam legibilidade da janela.

## Notas da equipe

- a tela ocupa toda a area da feature e separa secoes, paginas e editor em tres colunas continuas;
- criar secao bloqueia nome duplicado;
- excluir secao pede confirmacao, remove suas paginas e seleciona outra secao disponivel;
- criar, editar, copiar, salvar e excluir pagina atualizam o Firestore;
- exclusoes de secao e pagina usam o modal proprio das Notas, com foco contido, Escape e cancelamento pelo fundo;
- busca de secoes considera o nome e busca de paginas considera titulo e conteudo;
- tipo, tags e filtro de tipo nao aparecem na feature;
- itens da lista de paginas mostram somente titulo e data, sem previa do conteudo;
- navegar com alteracoes nao salvas pede confirmacao;
- digitar sem salvar nao grava Firestore nem altera a outra janela;
- depois do clique em Salvar, a outra janela recebe o documento confirmado;
- as colunas de secoes e paginas possuem a mesma largura;
- salvar pagina mostra check ao lado do titulo, e nome duplicado mostra X vermelho, ambos com fade de dois segundos;
- o modo static usa backup/latest/team-notes/manifest.js e data.js e bloqueia toda mutacao;
- remover o payload de outra feature nao torna Notas indisponivel;
- remover o payload de Notas nao torna Biblioteca ou Colecoes indisponiveis;
- uma falha `permission-denied` exclusiva de Notas nao cria alerta global nem
  troca as outras features para static;
- salvar ou excluir nao chama a GitHub Contents API;
- o backup global inclui secoes e paginas no mesmo commit das demais mudancas;
- desktop, tablet e mobile permanecem navegaveis sem rolagem horizontal.

Automacao principal:

```powershell
npm run test:team-notes
npm run test:static-independence
```

Os indicadores visuais e a propagacao entre dois clientes ainda exigem smoke
test no navegador. Testes de regras exigem Java e Emulator Suite; uma rodada
sem esses requisitos nao e validacao completa de seguranca.

## Registro de uma rodada

Anote commit, ambiente, navegadores, testes executados, falhas conhecidas e
resultado do smoke test. Nao declare producao aprovada quando um teste de regra
foi substituido apenas por verificacao visual.
