// Descritores das colecoes de configuracao. O formulario, a lista e a
// validacao sao gerados a partir daqui: uma tela generica em vez de sete telas
// copiadas. Se um campo novo entrar numa colecao, entra aqui.

export type TipoCampo = 'text' | 'textarea' | 'url' | 'bool' | 'number' | 'select'

export type CampoDef = {
  nome: string
  rotulo: string
  tipo: TipoCampo
  opcoes?: string[]
  obrigatorio?: boolean
  ajuda?: string
  padrao?: string | boolean | number
  largura?: 'cheia' | 'metade'
  linhas?: number
  classeTextarea?: string
}

export type Dependencia = { colecao: string; campo: string; descricao: string }

export type ColecaoDef = {
  chave: string
  rotulo: string
  singular: string
  descricao: string
  campoExibicao: string
  campoExibicaoSec?: string
  campoAtivo?: string
  temCliente: boolean
  campos: CampoDef[]
  dependentes?: Dependencia[]
}

export const COLECOES: ColecaoDef[] = [
  // A aba "Geração de imagem" NÃO passa pelo formulário genérico: ela é um
  // editor próprio (EditorGeracaoImagem) sobre a coleção config_geracao_imagem.
  // Aqui entra só a entrada de menu; os campos ficam no editor.
  {
    chave: 'geracao_imagem',
    rotulo: 'Geração de imagem',
    singular: 'configuração de geração de imagem',
    descricao:
      'Templates de prompt, cores e tipografia da marca e parâmetros da chamada de imagem. ' +
      'Editável aqui, sem mexer no código.',
    campoExibicao: 'nome',
    temCliente: false,
    campos: [{ nome: 'nome', rotulo: 'Nome', tipo: 'text' }],
  },
  // BACKUP (pedido do Carlos, 10/12): onde a cópia do banco fica. Não passa
  // pelo formulário genérico — é editor próprio, como a geração de imagem,
  // porque a coleção é de registro único e o campo principal é o link de uma
  // pasta do Drive. Entra aqui só para aparecer no menu das abas.
  {
    chave: 'backup',
    rotulo: 'Backup',
    singular: 'configuração de backup',
    descricao:
      'A pasta do Google Drive que recebe a cópia do banco. Aqui só se escolhe o destino; restaurar é procedimento.',
    campoExibicao: 'nome',
    temCliente: false,
    campos: [{ nome: 'nome', rotulo: 'Nome', tipo: 'text' }],
  },
  {
    chave: 'fontes',
    rotulo: 'Fontes',
    singular: 'fonte',
    descricao:
      'De onde o sistema lê notícia. Só entra endereço que responde: catálogo com fonte quebrada é pior que catálogo nenhum.',
    campoExibicao: 'nome',
    campoExibicaoSec: 'url',
    campoAtivo: 'ativo',
    temCliente: true,
    campos: [
      { nome: 'nome', rotulo: 'Nome da fonte', tipo: 'text', obrigatorio: true },
      {
        nome: 'url',
        rotulo: 'Endereço (URL)',
        tipo: 'url',
        obrigatorio: true,
        ajuda: 'Para RSS, o endereço do feed. Ex.: https://portal.com.br/feed/',
      },
      {
        nome: 'tipo',
        rotulo: 'Tipo',
        tipo: 'select',
        opcoes: ['rss', 'pagina'],
        obrigatorio: true,
        padrao: 'rss',
        largura: 'metade',
      },
      {
        nome: 'escopo',
        rotulo: 'Escopo',
        tipo: 'select',
        opcoes: ['setor', 'economia', 'geral'],
        obrigatorio: true,
        padrao: 'setor',
        largura: 'metade',
      },
      { nome: 'observacao', rotulo: 'Observação', tipo: 'textarea' },
    ],
  },
  {
    chave: 'termos',
    rotulo: 'Termos',
    singular: 'termo',
    descricao:
      'Assunto que a coleta persegue. Termo amplo traz blog perene; termo estreito traz notícia do dia.',
    campoExibicao: 'nome',
    campoAtivo: 'ativo',
    temCliente: true,
    campos: [
      { nome: 'nome', rotulo: 'Termo de busca', tipo: 'text', obrigatorio: true },
      {
        nome: 'prioridade',
        rotulo: 'Prioridade',
        tipo: 'number',
        ajuda: '1 é o mais importante. Ordena a busca.',
        largura: 'metade',
        padrao: 1,
      },
      { nome: 'observacao', rotulo: 'Por que este termo', tipo: 'textarea' },
    ],
    dependentes: [
      { colecao: 'noticias', campo: 'termo', descricao: 'notícia(s) apontam para este termo' },
    ],
  },
  {
    chave: 'canais',
    rotulo: 'Canais',
    singular: 'canal',
    descricao:
      'Onde o conteúdo sai. É esta lista que define quantas variantes por notícia: uma por canal ativo.',
    campoExibicao: 'nome',
    campoExibicaoSec: 'perfil_ref',
    campoAtivo: 'ativo',
    temCliente: true,
    campos: [
      { nome: 'nome', rotulo: 'Nome do canal', tipo: 'text', obrigatorio: true },
      {
        nome: 'tipo_rede',
        rotulo: 'Rede',
        tipo: 'select',
        opcoes: ['instagram', 'linkedin', 'facebook', 'youtube'],
        obrigatorio: true,
        largura: 'metade',
        padrao: 'instagram',
      },
      {
        nome: 'voz',
        rotulo: 'Voz',
        tipo: 'select',
        opcoes: ['eu', 'nos'],
        obrigatorio: true,
        largura: 'metade',
        padrao: 'eu',
        ajuda: '"eu" para perfil pessoal; "nós" para empresa.',
      },
      { nome: 'perfil_ref', rotulo: 'Perfil', tipo: 'text', ajuda: 'Ex.: ce.moretti' },
      {
        nome: 'status_implementacao',
        rotulo: 'Publicação automática',
        tipo: 'select',
        opcoes: ['nao_disponivel', 'pronto'],
        padrao: 'nao_disponivel',
      },
    ],
    dependentes: [
      { colecao: 'variantes', campo: 'canal', descricao: 'variante(s) usam este canal' },
      {
        colecao: 'publicacoes',
        campo: 'canal',
        descricao: 'publicação(ões) saíram por este canal',
      },
    ],
  },
  {
    chave: 'calendario_publicacao',
    rotulo: 'Calendário',
    singular: 'horário do calendário',
    descricao:
      'Quando sai o quê. Aprovado fora do dia ativo espera o próximo — é isso que impede publicação em rajada.',
    campoExibicao: 'dia_semana',
    campoExibicaoSec: 'horario',
    campoAtivo: 'ativo',
    temCliente: true,
    campos: [
      {
        nome: 'dia_semana',
        rotulo: 'Dia da semana',
        tipo: 'select',
        opcoes: ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo'],
        obrigatorio: true,
        largura: 'metade',
        padrao: 'segunda',
      },
      {
        nome: 'formato',
        rotulo: 'Formato',
        tipo: 'select',
        opcoes: ['reel', 'carrossel', 'estatico', 'artigo'],
        obrigatorio: true,
        largura: 'metade',
        padrao: 'carrossel',
      },
      {
        nome: 'pilar',
        rotulo: 'Pilar',
        tipo: 'select',
        opcoes: ['prova', 'objecao', 'autoridade'],
        obrigatorio: true,
        largura: 'metade',
        padrao: 'prova',
      },
      {
        nome: 'horario',
        rotulo: 'Horário',
        tipo: 'text',
        obrigatorio: true,
        largura: 'metade',
        padrao: '18:00',
        ajuda: 'Formato 24h: 18:00',
      },
    ],
  },
  {
    chave: 'marcas',
    rotulo: 'Base de marca',
    singular: 'perfil de marca',
    descricao:
      'Sem isto o sistema escreve textos iguais. É a referência de voz que a geração vai consultar.',
    campoExibicao: 'perfil',
    temCliente: true,
    campos: [
      {
        nome: 'perfil',
        rotulo: 'Perfil',
        tipo: 'text',
        obrigatorio: true,
        ajuda: 'Ex.: ce.moretti',
      },
      {
        nome: 'voz',
        rotulo: 'Voz',
        tipo: 'select',
        opcoes: ['eu', 'nos'],
        obrigatorio: true,
        largura: 'metade',
        padrao: 'eu',
      },
      { nome: 'posicionamento', rotulo: 'Posicionamento', tipo: 'textarea' },
      { nome: 'tom', rotulo: 'Tom de voz', tipo: 'textarea' },
      { nome: 'pilares', rotulo: 'Pilares de conteúdo', tipo: 'textarea' },
      {
        nome: 'o_que_nao_dizer',
        rotulo: 'O que NÃO dizer',
        tipo: 'textarea',
        ajuda: 'É a regra mais importante daqui: é ela que impede o erro grave.',
      },
      { nome: 'publico', rotulo: 'Público', tipo: 'textarea' },
      { nome: 'provas', rotulo: 'Provas e resultados', tipo: 'textarea' },
    ],
  },
  {
    chave: 'regras_engajamento',
    rotulo: 'Regras por rede',
    singular: 'regra de rede',
    descricao:
      'Limite de caracteres, hashtags e horário de cada rede. Quais formatos cada uma aceita não fica aqui: é o vínculo Rede × Tipos, dentro de Canais.',
    campoExibicao: 'tipo_rede',
    campoExibicaoSec: 'melhor_horario',
    temCliente: false,
    campos: [
      {
        nome: 'tipo_rede',
        rotulo: 'Rede',
        tipo: 'select',
        opcoes: ['instagram', 'linkedin', 'facebook', 'youtube'],
        obrigatorio: true,
        largura: 'metade',
        padrao: 'instagram',
      },
      {
        nome: 'limite_caracteres',
        rotulo: 'Limite de caracteres',
        tipo: 'number',
        obrigatorio: true,
        largura: 'metade',
        padrao: 2200,
      },
      { nome: 'gancho_ate', rotulo: 'Gancho até (caracteres)', tipo: 'number', largura: 'metade' },
      { nome: 'max_hashtags', rotulo: 'Máximo de hashtags', tipo: 'number', largura: 'metade' },
      { nome: 'cta_obrigatorio', rotulo: 'Exige chamada para ação', tipo: 'bool' },
      // "Formatos permitidos" saiu em 01/12: virou duplicado. Quem decide o
      // que cada rede aceita é o vínculo Rede × Tipos, dentro de Canais.
      { nome: 'melhor_horario', rotulo: 'Melhor horário', tipo: 'text' },
    ],
  },
  {
    chave: 'tipos_criativo',
    rotulo: 'Tipos de criativo',
    singular: 'tipo de criativo',
    descricao:
      'Cada tipo sabe COMO é escrito (skill) e COMO é montado (peças, quais levam imagem, saída). É daqui que sai o briefing de qualquer criativo.',
    campoExibicao: 'nome',
    campoExibicaoSec: 'saida',
    campoAtivo: 'ativo',
    temCliente: true,
    campos: [
      { nome: 'nome', rotulo: 'Nome', tipo: 'text', obrigatorio: true },
      {
        nome: 'saida',
        rotulo: 'Saída',
        tipo: 'select',
        opcoes: ['1080x1350', '1080x1920', '1920x1080', '1080x1080', 'texto'],
        largura: 'metade',
        ajuda: 'Formato da entrega. "texto" = artigo, sem imagem.',
      },
      { nome: 'gera_midia', rotulo: 'Gera mídia (imagem/vídeo)', tipo: 'bool', largura: 'metade' },
      {
        nome: 'papeis',
        rotulo: 'Peças (na ordem)',
        tipo: 'text',
        obrigatorio: true,
        ajuda:
          'A sequência de peças, separada por vírgula. Ex. carrossel v5: capa,contexto,leitura,consequencia,cta (máximo 5 lâminas, sem assinatura). É o esqueleto da montagem.',
      },
      {
        nome: 'papeis_com_imagem',
        rotulo: 'Peças que levam imagem',
        tipo: 'text',
        ajuda:
          'Quais dessas peças recebem cena gerada por IA. O resto é tipográfico. Carrossel usa no máximo 3: sete imagens custam 7x e saem inconsistentes.',
      },
      {
        nome: 'skill',
        rotulo: 'Skill',
        tipo: 'textarea',
        linhas: 10,
        classeTextarea: 'resize-y',
        ajuda:
          'Instrução fixa que se aplica sempre que um criativo deste tipo é gerado. Inclua a seção "## Montagem" com como a peça é montada e o que ela não pode ter. Ao aprovar uma notícia, este texto vira as "Instruções para o criativo" dela. Obrigatória para aprovar.',
      },
      { nome: 'disponivel_na_versao', rotulo: 'Disponível nesta versão', tipo: 'bool' },
      // EXCEÇÃO DE GERAÇÃO DE IMAGEM (pedido do Carlos, 08/12): opcional por
      // campo — preenchido, sobrepõe o global da aba "Geração de imagem"
      // (colecao config_geracao_imagem) só para este tipo.
      {
        nome: 'img_modelo',
        rotulo: 'Imagem — modelo (exceção)',
        tipo: 'text',
        largura: 'metade',
        ajuda: 'Opcional. Se preenchido, este tipo usa este modelo no lugar do global.',
      },
      {
        nome: 'img_aspect_ratio',
        rotulo: 'Imagem — proporção (exceção)',
        tipo: 'text',
        largura: 'metade',
        ajuda: 'Opcional. Ex.: 1:1 ou 9:16. Vazio = usa o global (4:5).',
      },
      {
        nome: 'img_rendering_speed',
        rotulo: 'Imagem — velocidade (exceção)',
        tipo: 'text',
        largura: 'metade',
        ajuda: 'Opcional. DEFAULT ou QUALITY. Vazio = usa o global.',
      },
    ],
    dependentes: [
      { colecao: 'variantes', campo: 'tipo_criativo', descricao: 'variante(s) usam este tipo' },
    ],
  },
  {
    // PEDIDO DO CARLOS (01/12): treinar a IA pela tela, sem mexer em código.
    //
    // Cada linha é uma regra. "palavra" e "frase" são aplicadas no texto pelo
    // motor; "situacao" vai no prompt como instrução. É a coleção que substitui
    // ele me chamar para cada ajuste de vocabulário.
    chave: 'regras_texto',
    rotulo: 'Regras de texto',
    singular: 'regra de texto',
    descricao:
      'O que a IA pode e não pode escrever. Palavra e frase são caçadas no texto pronto; situação vai como instrução para a IA. Vale na próxima rodada, sem publicar código.',
    campoExibicao: 'termo',
    campoExibicaoSec: 'tipo',
    campoAtivo: 'ativo',
    temCliente: true,
    campos: [
      {
        nome: 'tipo',
        rotulo: 'Permitida ou proibida',
        tipo: 'select',
        opcoes: ['proibida', 'permitida'],
        obrigatorio: true,
        padrao: 'proibida',
        largura: 'metade',
      },
      {
        nome: 'alvo',
        rotulo: 'O que a regra pega',
        tipo: 'select',
        opcoes: ['palavra', 'frase', 'situacao'],
        obrigatorio: true,
        padrao: 'palavra',
        largura: 'metade',
        ajuda: '"palavra" e "frase" são removidas do texto. "situacao" é instrução.',
      },
      {
        nome: 'termo',
        rotulo: 'Palavra ou frase',
        tipo: 'text',
        ajuda: 'Para palavra e frase. Para situação, use um nome curto (ex.: PESSOAS).',
      },
      {
        nome: 'o_que_fazer',
        rotulo: 'Quando encontrar',
        tipo: 'select',
        opcoes: ['remover', 'trocar', 'avisar'],
        padrao: 'remover',
        largura: 'metade',
        ajuda: '"remover" apaga o trecho; "trocar" põe o substituto; "avisar" só instrui a IA.',
      },
      {
        nome: 'substituir_por',
        rotulo: 'Substituir por',
        tipo: 'text',
        largura: 'metade',
        ajuda: 'Só para "trocar". Deixe vazio para apagar.',
      },
      {
        nome: 'instrucao',
        rotulo: 'Instrução para a IA',
        tipo: 'textarea',
        linhas: 4,
        classeTextarea: 'resize-y',
        ajuda: 'Como a IA deve agir. É este texto que entra no pedido dela.',
      },
      {
        nome: 'contexto',
        rotulo: 'Por quê / quando vale',
        tipo: 'textarea',
        linhas: 2,
        classeTextarea: 'resize-y',
        ajuda: 'Explicação que também vai para a IA. Opcional.',
      },
      {
        nome: 'tipos',
        rotulo: 'Só nestes tipos',
        tipo: 'text',
        ajuda: 'Vazio = todos. Nomes separados por vírgula (ex.: carrossel, Reels).',
      },
      { nome: 'ordem', rotulo: 'Ordem', tipo: 'number', largura: 'metade', padrao: 10 },
    ],
  },
  {
    chave: 'motivos_descarte',
    rotulo: 'Motivos de descarte',
    singular: 'motivo de descarte',
    descricao:
      'Os motivos que aparecem ao descartar um rascunho em Aprovar. Cada motivo cadastrado vira uma opção no modal.',
    campoExibicao: 'nome',
    temCliente: false,
    campos: [{ nome: 'nome', rotulo: 'Motivo', tipo: 'text', obrigatorio: true }],
  },
]

export function acharColecao(chave: string): ColecaoDef | undefined {
  return COLECOES.find((c) => c.chave === chave)
}
