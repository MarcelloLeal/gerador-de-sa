/* Conteúdo de demonstração — permite testar o gerador de planilha sem chave de API. */
window.EP190_DEMO = {
  sa: {
    titulo: "Diagnóstico e plano de manutenção preventiva para prensa hidráulica",
    estrategias: ["Projeto", "Pesquisa Aplicada"],
    contextualizacao:
      "A Metalúrgica Serra Verde, empresa de médio porte do segmento metalmecânico sediada em Barra Mansa (RJ), atua há dezoito anos no fornecimento de componentes estampados para o setor automotivo. Sua linha de estampagem é composta por quatro prensas hidráulicas de 150 toneladas, responsáveis por 70% da produção diária. Nos últimos seis meses, a equipe de manutenção passou a registrar paradas não programadas recorrentes na prensa P-03, sempre associadas à perda de força no cilindro principal, ao aquecimento anormal do óleo e a vazamentos intermitentes nas conexões.\n\n" +
      "O histórico disponível é incompleto: os apontamentos limitam-se a anotações manuais em caderno, sem registro de pressão, vazão ou temperatura no momento da falha. Apesar disso, estima-se que cada parada dure, em média, 45 minutos e ocorra de oito a doze vezes por mês, comprometendo o cumprimento de prazos e elevando o custo de manutenção corretiva. A direção industrial definiu como meta reduzir em 30% o tempo total de paradas não programadas até o final do semestre, sem ampliar o quadro de mantenedores.\n\n" +
      "Nesse contexto, a unidade curricular Manutenção de Sistemas Hidráulicos e Pneumáticos propõe aos estudantes do curso Técnico em Mecânica assumirem o papel de uma equipe técnica de manutenção, contratada para investigar as causas das falhas e apresentar um plano de melhoria exequível. A situação integra conhecimentos de hidráulica, metrologia, desenho técnico, segurança do trabalho e gestão da manutenção, articulando as unidades curriculares do Projeto Integrador e aproximando o estudante das rotinas de diagnóstico e tomada de decisão do mundo do trabalho.\n\n" +
      "Os estudantes terão acesso ao manual da prensa, ao esquema hidráulico, aos registros de manutenção e a uma bancada didática que reproduz o circuito principal. Poderão entrevistar o supervisor de produção e o técnico responsável, bem como realizar medições controladas com instrumentos calibrados. Espera-se que a investigação respeite os procedimentos de segurança, a disponibilidade da linha e o prazo de três semanas definido pela coordenação do curso.",
    desafio:
      "Elaborar, em equipe de até quatro estudantes, um diagnóstico técnico das falhas recorrentes da prensa P-03 e um plano de manutenção preventiva que reduza o tempo de paradas não programadas, considerando as restrições de custo, de prazo e de disponibilidade da linha de produção.\n\n" +
      "A equipe deverá inspecionar o circuito hidráulico na bancada didática e na prensa, medir pressão, vazão e temperatura nos pontos indicados pelo instrutor, confrontar os valores obtidos com as especificações do fabricante e registrar as evidências em ficha técnica. A partir dos dados, deve formular hipóteses de causa raiz, testá-las de forma segura e justificar a mais provável com base em princípios de hidráulica e em normas de manutenção.\n\n" +
      "Como entrega, a equipe apresentará um relatório técnico com o diagnóstico, o memorial de cálculo das perdas de carga e da seleção de componentes, o plano de manutenção preventiva com periodicidade e responsáveis, e uma proposta de indicadores para acompanhar a redução das paradas. O plano deve observar as normas de segurança, prever o descarte correto do óleo e ser viável com os recursos disponíveis na empresa. A apresentação final, de até 15 minutos, será dirigida ao supervisor de produção e ao instrutor, que avaliarão a consistência técnica, a clareza da argumentação e a aplicabilidade das propostas.",
    resultados: [
      "Relatório técnico de diagnóstico, com registro das medições, evidências e justificativa da causa raiz.",
      "Memorial de cálculo das perdas de carga e da seleção de componentes do circuito hidráulico.",
      "Plano de manutenção preventiva com periodicidade, responsáveis, recursos e procedimentos de segurança.",
      "Proposta de indicadores de desempenho para acompanhar paradas não programadas e custos de manutenção.",
      "Apresentação executiva de até 15 minutos, com defesa técnica das conclusões e das melhorias propostas.",
    ],
    capacidades: [
      {
        capacidade:
          "Executar o diagnóstico de falhas em sistemas hidráulicos, aplicando roteiros de inspeção e instrumentos de medição, com base nas especificações do fabricante e nos procedimentos de segurança.",
        conhecimentos:
          "Princípios de hidráulica e transmissão de força\nSimbologia e leitura de esquemas hidráulicos\nProcedimentos de inspeção e diagnóstico de falhas\nUso de manômetros, medidores de vazão e termômetros\nNormas de segurança aplicadas a sistemas pressurizados",
        criterio:
          "O diagnóstico deve identificar a causa raiz com base em pelo menos três medições registradas, comparadas às especificações do fabricante, e apresentar justificativa técnica coerente; erros de leitura ou ausência de registro invalidam a etapa.",
        critico: true,
        desejavel: false,
      },
      {
        capacidade:
          "Interpretar esquemas hidráulicos e documentos técnicos, relacionando símbolos, componentes e funções do circuito à operação da prensa.",
        conhecimentos:
          "Simbologia ISO 1219\nCircuitos de comando e de potência\nFunção de bombas, válvulas, atuadores e acumuladores\nCatálogos e manuais de fabricantes",
        criterio:
          "A interpretação deve localizar corretamente todos os componentes solicitados no esquema e explicar a função de cada um no circuito, com no máximo um erro de identificação.",
        critico: true,
        desejavel: false,
      },
      {
        capacidade:
          "Selecionar instrumentos de medição e componentes hidráulicos, dimensionando-os a partir de parâmetros de pressão, vazão e perda de carga.",
        conhecimentos:
          "Grandezas e unidades de pressão, vazão e temperatura\nCálculo de perda de carga\nCritérios de seleção de bombas, válvulas e tubulações\nFaixas de medição e calibração de instrumentos",
        criterio:
          "O memorial deve apresentar cálculo completo, unidades coerentes e escolha de componentes compatível com a faixa de operação; admite-se uma imprecisão de até 5% no dimensionamento.",
        critico: true,
        desejavel: false,
      },
      {
        capacidade:
          "Elaborar plano de manutenção preventiva para sistemas hidráulicos, definindo periodicidade, recursos e responsáveis.",
        conhecimentos:
          "Tipos e estratégias de manutenção\nPlanos de manutenção e ordens de serviço\nIndicadores de manutenção (MTBF, MTTR e disponibilidade)\nGestão de peças e insumos",
        criterio:
          "O plano deve cobrir os componentes críticos identificados no diagnóstico, com periodicidade justificada e responsáveis definidos, e ser executável com os recursos disponíveis.",
        critico: false,
        desejavel: true,
      },
      {
        capacidade:
          "Aplicar procedimentos de segurança e de descarte de resíduos na manutenção de sistemas hidráulicos, em conformidade com as normas técnicas e ambientais.",
        conhecimentos:
          "Riscos de sistemas pressurizados\nEquipamentos de proteção individual e coletiva\nBloqueio e etiquetagem (LOTO)\nDescarte e reciclagem de óleo hidráulico\nNR-12 e NR-26",
        criterio:
          "O plano e a execução devem prever bloqueio da fonte de energia, uso de EPIs e destinação adequada do óleo, sem nenhuma não conformidade de segurança observada durante a prática.",
        critico: true,
        desejavel: false,
      },
    ],
    recursos: {
      materialConsumo:
        "Estopa, óleo hidráulico ISO VG 46, luvas descartáveis, etiquetas de identificação e fichas de registro",
      ferramentas:
        "Jogo de chaves combinadas, torquímetro, chaves Allen, alicate de pressão e chave de filtro",
      epis: "Óculos de proteção, luvas resistentes a óleo, calçado de segurança e proteção auditiva",
      epcs: "Kit de contenção de vazamentos, sinalização de área e extintor classe B",
      equipamentos:
        "Bancada hidráulica didática, prensa hidráulica de 150 t, manômetro digital e medidor de vazão",
      instrumentos:
        "Manômetro de 0 a 250 bar, termômetro infravermelho, paquímetro e trena",
      bibliografia:
        "FIALHO, Arivelto Bustamante. Automação hidráulica: projetos, dimensionamento e análise de circuitos. 6. ed. São Paulo: Érica, 2011.\nLINSINGEN, Irlan von. Fundamentos de sistemas hidráulicos. 2. ed. Florianópolis: Editora da UFSC, 2001.\nSENAI. Departamento Nacional. Metodologia SENAI de educação profissional. Brasília: SENAI/DN, 2013.",
    },
  },
};
