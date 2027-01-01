export type ClientStatus = "ativo" | "em_breve" | "inativo";

export type Client = {
  slug: string;
  name: string;
  legalName: string;
  cnpj: string;
  segment: string;
  monogram: string;
  accent: string;
  accentDark: string;
  status: ClientStatus;
  responsible: string;
  regime: string;
  // Tema do painel (depois de selecionar o cliente). "dark" é o padrão.
  // "black-gold" é o tema exclusivo preto + dourado (usado pela Connect).
  theme?: "dark" | "light" | "black-gold";
  // Quando definido, "Acessar painel" abre esse link externo em vez do painel interno.
  externalUrl?: string;
  // Nomes que aparecem no extrato bancário quando é a própria empresa (ex.: um nome fantasia
  // usado em outra conta) — usado na Conciliação Bancária pra detectar automaticamente
  // transferências entre contas próprias. Sem isso, o padrão é o próprio nome do cliente.
  titularKeywords?: string[];
  // "financeiro" (padrão) mostra o painel financeiro normal (DRE, Contas a Pagar/Receber etc.).
  // "tarefas" troca todo o painel por um quadro de tarefas estilo Todoist — usado pra clientes
  // que na verdade são espaços de organização interna, não empresas com financeiro de verdade.
  // "marketplaces" é um painel enxuto só com a aba Marketplaces (lucro venda a venda + Telegram),
  // pra lojas de marketplace que não usam o financeiro completo — não precisa de dados financeiros.
  tipo?: "financeiro" | "tarefas" | "marketplaces";
  // Quando true, esconde a aba "Conciliação Bancária" do menu do cliente — usado quando a
  // conciliação já é feita fora do sistema (ex.: direto no Conta Azul), como a Store Pluss.
  conciliacaoExterna?: boolean;
  // Quando true, mostra a aba "Informações do DRE" — onde a receita/CMV/comissão por
  // marketplace são digitadas manualmente (ver ClientFinanceData.marketplaceManual).
  temInformacoesDre?: boolean;
  // Quando true, o drill-down da linha "RECEITA" do DRE abre por classificação de Contas a
  // Receber (ex.: Honorários, Certificado Digital, Vendas de Sistemas) em vez do padrão por forma
  // de recebimento (Pix/Cartão/etc.) — usado quando o cliente tem tipos de receita bem definidos
  // e quer ver quanto cada um representa, igual a um DRE contábil tradicional.
  temReceitaPorClassificacao?: boolean;
  // "sidebar" troca o menu de abas horizontal (padrão) por uma barra lateral vertical, com os
  // itens empilhados um abaixo do outro à esquerda do conteúdo.
  navLayout?: "sidebar";
  // Quando true, mostra a aba "Precificação" — calculadora de margem/preço por produto e
  // plataforma de venda, com ponto de equilíbrio a partir dos custos fixos cadastrados.
  temPrecificacao?: boolean;
  // Quando true, mostra a aba "Marketplaces" também no painel financeiro completo (clientes do tipo
  // "marketplaces" já têm a aba sempre, ver temAbaMarketplaces em lib/data/clients.ts).
  temMarketplaces?: boolean;
};

export type MonthlyFinancials = {
  month: string;
  receita: number;
  despesa: number;
};

export type CashFlowPoint = {
  month: string;
  entradas: number;
  saidas: number;
  saldo: number;
};

export type DreLine = {
  label: string;
  value: number;
  isTotal?: boolean;
  isSubtotal?: boolean;
  indent?: boolean;
  negative?: boolean;
};

export type Status = "pago" | "recebido" | "pendente" | "atrasado" | "agendado" | "conciliado" | "nao_conciliado";

export type Payable = {
  id: string;
  favorecido: string;
  categoria: string;
  classificacao: string;
  vencimento: string;
  valor: number;
  status: Status;
  pagamento?: string;
  descricao: string;
  conta?: string;
};

export type Receivable = {
  id: string;
  cliente: string;
  categoria: string;
  classificacao: string;
  descricao: string;
  vencimento: string;
  valor: number;
  status: Status;
  recebimento?: string;
  formaRecebimento?: string;
  // Em qual conta bancária o valor entrou (ex.: "Bradesco", "PagBank", "Caixa Físico") — distinto
  // de formaRecebimento (que é o MEIO de pagamento, ex.: Pix/Cartão). Usado pelo ledger de Contas.
  conta?: string;
};

// Transferência entre contas da própria empresa (ex.: PagBank → Bradesco) — nunca entra no DRE
// nem em Contas a Pagar/Receber, só aparece como um movimento de saída numa conta e entrada na
// outra na tela de Contas.
export type TransferenciaConta = {
  id: string;
  data: string;
  valor: number;
  contaOrigem: string;
  contaDestino: string;
  descricao: string;
};

export type BankTransaction = {
  id: string;
  data: string;
  descricao: string;
  categoria: string;
  valor: number;
  status: Status;
};

export type TaxObligation = {
  id: string;
  nome: string;
  competencia: string;
  vencimento: string;
  valor: number;
  status: Status;
};

export type ExpenseSlice = {
  label: string;
  value: number;
  color: string;
};

export type DreGridRow = {
  label: string;
  values: number[];
  acumulado: number;
  isHeader?: boolean;
  isSubtotal?: boolean;
  isTotal?: boolean;
  isSection?: boolean;
  indent?: boolean;
  negative?: boolean;
  expandable?: boolean;
  // Linhas de destaque (ver LinhaDestaqueDre.grupo) agrupadas dentro dessa — quando presente, a
  // linha vira uma seção colapsável mostrando o somatório, e clicar nela abre essas linhas
  // (mesma ideia visual de uma classificação expandindo em categorias).
  children?: DreGridRow[];
};

export type CategoryGroup = {
  classificacao: string;
  color: string;
  padrao: boolean;
  categorias: { nome: string; padrao: boolean }[];
};

// Marketplaces em que a Store Pluss vende — receita, CMV e comissão de cada um são digitados
// manualmente (vêm de fora do sistema), não de Contas a Receber/Pagar. Cada array tem 12
// posições (índice 0 = Jan, 11 = Dez).
export type MarketplaceCanal = "mercadoLivre" | "shopee" | "shein" | "tiktok";
export type MarketplaceMensal = {
  receita: number[];
  cmv: number[];
  comissao: number[];
  // Frete que a própria plataforma desconta direto do repasse (ex.: Tiktok Shop, Mercado
  // Envios) — vira linha própria no DRE, separada do "Frete pago" (Contas a Pagar). Existe em
  // todos os canais pra manter o formato uniforme, mas só é exibido/usado nos que o cliente pediu.
  freteDescontado: number[];
  // Ads/afiliados/publicidade paga dentro do próprio marketplace (ex.: Shopee Ads, Afiliados
  // Mercado Livre) — meses sem relatório automático pra puxar esse valor; o cliente digita aqui
  // mês a mês. Existe em todos os canais, mas só é exibido nos que o cliente pediu.
  ads: number[];
  // Armazenagem cobrada pelo próprio marketplace (ex.: Armazenamento Full do Mercado Livre) —
  // deduzida direto do repasse, igual freteDescontado/ads. Existe em todos os canais pra manter o
  // formato uniforme, mas só é exibido/usado nos que o cliente pediu.
  armazenamento: number[];
  // Anúncios pagos dentro do próprio marketplace quando o canal já relata esse valor separado de
  // ads/afiliados (ex.: Anúncios (ADS) do Mercado Livre, distinto de "Afiliados Mercado Livre" em
  // ads acima). Existe em todos os canais pra manter o formato uniforme, mas só é exibido/usado
  // nos que o cliente pediu.
  anuncios: number[];
};

// Uma linha de dedução do DRE que aparece destacada, entre a Receita e o "Lucro Bruto ou Valor a
// Gastar" — em vez de cair genericamente na seção de Despesas lá embaixo. A fonte pode ser: o
// total de uma ou mais classificações inteiras de Contas a Pagar, categorias específicas dentro
// de classificações (pra separar sem duplicar), ou um campo digitado manualmente por marketplace.
export type LinhaDestaqueDre = {
  rotulo: string;
  classificacoes?: string[];
  categorias?: { classificacao: string; categoria: string }[];
  marketplaceCampo?: { canal: MarketplaceCanal; campo: keyof MarketplaceMensal };
  // Soma, por mês (pela data de vencimento), os Recebíveis com status "pendente" — usado pra uma
  // linha de "Inadimplência" no DRE baseada no que foi lançado em Contas a Receber mas não
  // recebido, em vez de vir de Contas a Pagar. Sem lista, soma todas as classificações.
  receivablesPendentesClassificacoes?: string[];
  // Igual a receivablesPendentesClassificacoes, mas por COMPETÊNCIA: soma, no mês de vencimento,
  // todo Recebível que não foi recebido dentro do próprio mês de vencimento — seja porque ainda
  // está em aberto (status "pendente") ou porque foi recebido só depois (recebimento num mês
  // posterior ao vencimento). Usado quando o DRE de um mês já foi "fechado"/apresentado antes do
  // recebimento chegar, e esse valor deve contar como inadimplência daquele mês mesmo que tenha
  // sido pago depois — o Fluxo de Caixa mostra esse mesmo recebimento atrasado como "Recuperação
  // de Inadimplência" no mês em que o dinheiro de fato entrou (ver
  // ClientFinanceData.recuperacaoInadimplenciaFluxoCaixa). Sem lista, soma todas as classificações.
  receivablesAtrasadosClassificacoes?: string[];
  // Quando setado, essa linha não aparece solta no DRE — ela entra dentro de uma seção colapsável
  // com esse nome, junto com as outras linhas que tiverem o mesmo grupo (na ordem em que
  // aparecem em linhasDestaqueDre). A seção mostra o somatório de todas elas e expande pra
  // mostrar cada uma ao clicar.
  grupo?: string;
};

export type ClientFinanceData = {
  seedPayables: Payable[];
  seedReceivables: Receivable[];
  seedCategoriasPagar: CategoryGroup[];
  seedCategoriasReceber: CategoryGroup[];
  // Incremente sempre que EDITAR manualmente seedPayables/seedReceivables/seedCategoriasPagar/
  // seedCategoriasReceber neste arquivo (novo lançamento, importação, correção). Isso faz o
  // navegador do cliente descartar sozinho a cópia salva desses dados (localStorage) e usar a
  // versão nova — sem precisar de F5 forçado nem de limpar o localStorage manualmente. O que o
  // próprio cliente digitou pela tela (marketplaceManual, transferências, saldo inicial, e
  // qualquer lançamento criado por ele mesmo em "Nova despesa"/"Nova conta a receber") nunca é
  // apagado por isso. Ausente = versão 1.
  dataVersion?: number;
  // O DRE/Fluxo de Caixa/Resumo agrupam tudo por "mês do ano" (0-11), sem olhar o ano — correto
  // enquanto cada cliente só tinha um ano de dados. Quando um cliente passa a ter lançamentos de
  // mais de um ano (ex.: Connect, com provisão de 2027 além de 2026), isso faz os dois anos se
  // misturarem no mesmo balde de mês. anoDre restringe computeFinanceSummary/computeFluxoCaixa a
  // um único ano (formato "AAAA") até o sistema ganhar suporte a seletor de ano de verdade —
  // seedPayables/seedReceivables continuam com todos os anos, só o agrupamento mensal é filtrado.
  // Ausente = sem filtro (comportamento de sempre, correto pra todo cliente de um ano só).
  anoDre?: string;
  deducoesManuais: { impostos: number; inadimplencia: number; investimentos: number };
  // CMV (preço de custo do produto vendido) informado manualmente por mês — não vem dos
  // pagamentos a fornecedor em Contas a Pagar. Índice 0 = Jan, 11 = Dez. Ainda pendente de
  // preenchimento com valores reais para a maioria dos clientes.
  cmvManual?: number[];
  // Abre a linha "(-) CMV" do DRE em sub-linhas por empresa do grupo (ex.: MJ Prime, Borba) —
  // cada uma só pra exibição/drill-down, com a % de representação sobre a receita total. A soma
  // dos "valores" de cada empresa, mês a mês, deve bater exatamente com cmvManual (mais o que já
  // vem de Contas a Pagar/marketplace) — não altera nenhum total do DRE, só detalha de onde vem.
  // Um mês sem valor pra essa empresa é null (ainda não temos o dado), não 0 — 0 significaria
  // "confirmado que essa empresa não teve CMV nesse mês", o que normalmente não é o caso.
  cmvManualPorEmpresa?: { label: string; valores: (number | null)[] }[];
  // Classificações de Contas a Pagar que NÃO entram no DRE (nem em despesa nem em CMV) — usado
  // quando esse custo já está representado de outra forma (ex.: CMV informado por marketplace).
  classificacoesForaDoDre?: string[];
  // Igual a classificacoesForaDoDre, mas no nível de categoria — tira só essa categoria
  // específica do total normal da classificação, usado quando ela já é mostrada em outro lugar do
  // DRE (ex.: uma linha de destaque própria dentro de "Deduções de Receita Ligadas à Venda").
  categoriasForaDoDre?: { classificacao: string; categoria: string }[];
  // Classificações de Contas a Pagar que entram no DRE dentro do detalhamento do CMV, em vez de
  // como linha de despesa própria — ex.: insumos/embalagens que compõem o custo do produto.
  classificacoesNoCmv?: string[];
  // Quando true, a linha "(-) CMV" some do DRE inteiramente — pra clientes de serviço/honorário
  // que não têm custo de mercadoria vendida (ex.: Connect Ecommerce).
  ocultarCmv?: boolean;
  // Receita/CMV/comissão por marketplace, digitados manualmente (ver MarketplaceMensal acima).
  // Quando presente, soma automaticamente na RECEITA e no CMV do DRE, e a Comissão vira uma
  // linha própria de dedução.
  marketplaceManual?: Record<MarketplaceCanal, MarketplaceMensal>;
  // Linhas de dedução destacadas do DRE (frete pago, devoluções, impostos etc.), na ordem em que
  // aparecem entre a Receita e o "Lucro Bruto ou Valor a Gastar" — ver LinhaDestaqueDre acima.
  // Quando presente, substitui o fluxo padrão de "Receita Líquida" + deducoesManuais por esse.
  linhasDestaqueDre?: LinhaDestaqueDre[];
  // Canais cuja comissão sai da linha genérica "(-) Comissões de Marketplace" (soma de todos os
  // canais) pra virar linha de destaque própria em linhasDestaqueDre (marketplaceCampo, campo
  // "comissao") — usado quando o cliente quer ver a comissão de um canal específico destacada, em
  // vez de escondida dentro do total genérico.
  canaisComissaoDestacada?: MarketplaceCanal[];
  // Saldo bancário real (soma de todas as contas) que o cliente informa mês a mês, pra conferir
  // se o Fluxo de Caixa calculado a partir dos lançamentos bate com o banco de verdade. Índice 0
  // = Jan, 11 = Dez; meses sem valor informado ficam undefined (não é o mesmo que "saldo zero").
  // Quando presente pro mês de referência do Fluxo de Caixa, vira o saldoInicial do cálculo (em
  // vez de 0) e o saldoFinal calculado é comparado com o saldoFinalInformado — uma diferença aqui
  // costuma indicar lançamento faltando ou duplicado.
  saldoBancarioMensal?: ({ saldoInicial: number; saldoFinalInformado: number } | undefined)[];
  // Linhas do DRE (por "label", igual aparecem em dreGrid — ex.: "(-) Comissões de Marketplace",
  // "Frete pago", "Imposto") que devem contar como custo VARIÁVEL no cálculo de Margem de
  // Contribuição/Ponto de Equilíbrio, além do CMV (que já entra sempre). Sem isso, só o CMV é
  // considerado variável — correto pra a maioria dos clientes, mas subestima o custo variável real
  // de quem vende em marketplace (onde comissão/frete/imposto também variam com cada venda).
  custosVariaveisDre?: string[];
  // Classificações de Contas a Pagar que somam em cima de "custos fixos" na Margem de
  // Contribuição/Ponto de Equilíbrio, mesmo quando excluídas do DRE em si (ex.: COMPRA DE
  // PRODUTOS, que fica fora do DRE pra não duplicar o CMV que já vem do marketplace, mas
  // continua sendo dinheiro que precisa sair pra manter o negócio girando).
  custosFixosClassificacoesExtras?: string[];
  // Exceções pontuais pro cálculo de Margem de Contribuição/Ponto de Equilíbrio: exclui, só no(s)
  // mês(es) indicado(s) (0 = Jan ... 11 = Dez), o valor de linhas específicas de custosVariaveisDre
  // (ex.: um imposto atrasado pago em lote num único mês, que não representa o custo variável
  // recorrente e distorce o PE daquele mês pra cima). Não afeta o DRE em si — só essa análise.
  excecoesPontoEquilibrio?: { mes: number; linhas: string[] }[];
  // Quando true, o Fluxo de Caixa separa, numa linha própria ("Recuperação de Inadimplência"),
  // os recebimentos cujo mês de recebimento veio depois do mês de vencimento — em vez de somar
  // junto com a forma de recebimento normal (Pix/Cartão/etc.). Pensado pra andar junto com
  // LinhaDestaqueDre.receivablesAtrasadosClassificacoes no DRE (mesmo recebimento atrasado: conta
  // como inadimplência no mês de vencimento, e como recuperação no mês em que entrou de fato).
  recuperacaoInadimplenciaFluxoCaixa?: boolean;
  fluxoCaixaPeriodo: string;
  fluxoCaixaKpis: {
    saldoInicial: number;
    recebimentos: number;
    pagamentos: number;
    geracaoLiquida: number;
    geracaoLiquidaPct: number;
    saldoFinal: number;
    crescimentoCaixa: number;
    // Presentes só quando o mês de referência tem saldoBancarioMensal informado (ver acima).
    saldoFinalInformado?: number;
    diferencaSaldo?: number;
  };
  faturamentoXRecebimentos: { faturamento: number; recebido: number; conversaoEmCaixa: number; diferenca: number };
  maioresRecebimentos: { data: string; valor: number; pctTotal: number }[];
  maioresPagamentos: { data: string; valor: number; pctTotal: number }[];
  indicesFinanceiros: { label: string; value: string }[];
  destaquesPeriodo: { title: string; desc: string }[];
  resumoExecutivo: string[];
  pontoDeAtencao: string;
};
