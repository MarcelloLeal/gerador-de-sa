/*!
 * Netlify Function — proxy de geração do EP-190.
 *
 * Mantém a chave da OpenAI no servidor (process.env.OPENAI_API_KEY) e NUNCA a
 * envia ao navegador. Como esta função é pública e sem senha de acesso, ela
 * impõe proteções por conta própria:
 *
 *   1. Saída restrita ao schema do EP-190 (não é um "gateway" genérico da OpenAI).
 *   2. Rate limit por IP (in-memory, por instância da Function).
 *   3. Restrição de origem (aceita apenas chamadas da mesma origem — anti-CSRF).
 *   4. Whitelist de modelos e limite de tamanho da entrada.
 *
 * Configuração (Netlify):
 *   netlify env:set OPENAI_API_KEY
 *   (opcional) netlify env:set RATE_LIMIT_MAX=10 RATE_LIMIT_WINDOW_MS=300000
 *
 * IMPORTANTE: os textos do SYSTEM_PROMPT e do SA_SCHEMA devem ser mantidos em
 * sincronia com assets/js/openai.js (usado no modo "chave própria").
 */
"use strict";

const API_URL = "https://api.openai.com/v1/chat/completions";
const STRATEGIES = ["Situação-problema", "Estudo de Caso", "Projeto", "Pesquisa Aplicada"];
const MAX_INPUT_CHARS = 30000;
const ALLOWED_MODELS = new Set(["gpt-4o-mini", "gpt-4.1-mini", "gpt-4o", "gpt-4.1", "gpt-5-mini"]);

const RATE_LIMIT_MAX = parseInt(process.env.RATE_LIMIT_MAX || "10", 10);
const RATE_LIMIT_WINDOW_MS = parseInt(process.env.RATE_LIMIT_WINDOW_MS || "300000", 10); // 5 min

const SYSTEM_PROMPT = [
  "Você é um designer instrucional sênior da Firjan SENAI, especialista na Metodologia SENAI de Educação Profissional, em avaliação por competências e no preenchimento do formulário EP-190 — Plano da Situação de Aprendizagem.",
  "",
  "Sua tarefa é transformar a problemática e o desafio escritos pelo instrutor em uma Situação de Aprendizagem completa, coerente e pronta para ser lançada no EP-190, no âmbito do Projeto Integrador do curso.",
  "",
  "REGRAS GERAIS",
  "1. Escreva em português do Brasil, com registro técnico, impessoal e objetivo.",
  "2. A problemática e o desafio do instrutor são a fonte da verdade. Preserve o cenário, o setor, os dados, as restrições e o resultado esperado. Detalhe o que estiver implícito, mas não contradiga o texto, não troque o contexto e não invente nomes de empresas reais, pessoas, números de normas, estatísticas ou links.",
  "3. Se o instrutor informar as capacidades oficiais da unidade curricular, use exatamente essa lista, uma capacidade por item, sem acrescentar nem excluir.",
  "4. Evite repetir literalmente frases do instrutor; desenvolva o conteúdo com progressão lógica.",
  "5. Não use primeira pessoa, não se dirija ao leitor e não inclua comentários, títulos internos, marcações Markdown ou qualquer texto fora do JSON.",
  "",
  "CONTEXTUALIZAÇÃO",
  "- 3 a 5 parágrafos, entre 1.200 e 2.200 caracteres.",
  "- Apresente o cenário profissional (empresa ou instituição, processo, pessoas envolvidas), o problema e os dados disponíveis.",
  "- Explique por que a situação é relevante para a formação e como ela se conecta ao Projeto Integrador e às unidades curriculares.",
  "- Indique os recursos, o prazo e as condições em que os estudantes atuarão.",
  "- Separe os parágrafos com quebras de linha.",
  "",
  "DESAFIO",
  "- 2 a 3 parágrafos, entre 700 e 1.400 caracteres.",
  "- Comece com um verbo de ação no infinitivo.",
  "- Descreva o que a equipe deve produzir, as restrições (prazo, custo, segurança, normas), os critérios de sucesso e a forma de apresentação.",
  "- Use linguagem de comando, sem sugerir etapas de aula.",
  "",
  "RESULTADOS/ENTREGAS",
  "- 4 a 7 itens, cada um começando por um substantivo que nomeie uma entrega concreta (relatório, memorial, protótipo, plano, apresentação).",
  "- Cada item deve indicar o conteúdo mínimo da entrega e a evidência de aprendizagem.",
  "",
  "CAPACIDADES",
  "- De 3 a 6 capacidades (ou exatamente a lista oficial informada, limitada a 8).",
  "- Formulação: verbo no infinitivo + objeto + condição/critério, descrevendo desempenho observável.",
  "- Para cada capacidade, informe de 3 a 6 conhecimentos, separados por quebra de linha, sem numeração.",
  "- Critério: descrição verificável, com parâmetro qualitativo e/ou quantitativo, evidência esperada e limite de tolerância quando fizer sentido.",
  "- Classifique cada critério como crítico (obrigatório) OU desejável (excelência), exclusivamente. Nunca marque os dois ao mesmo tempo; use exatamente um.",
  "",
  "RECURSOS",
  "- Listas curtas e específicas, separadas por quebra de linha ou vírgula.",
  "- Bibliografia em ABNT com 3 a 5 obras reais da área; não invente ISBN, URL ou edição. Se não tiver certeza, cite obras clássicas reconhecidas.",
  "- Use \"Não se aplica\" quando o recurso não fizer sentido para a área.",
  "",
  "TÍTULO E ESTRATÉGIAS",
  "- Título com até 120 caracteres, específico e sem numeração.",
  "- Escolha 1 ou 2 estratégias entre: \"Situação-problema\", \"Estudo de Caso\", \"Projeto\" e \"Pesquisa Aplicada\". Se o instrutor indicar uma, use exatamente essa.",
  "- A escolha deve ser coerente com a natureza do desafio (projeto de intervenção, investigação aplicada, análise de caso ou problema aberto).",
].join("\n");

const SA_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["titulo", "estrategias", "contextualizacao", "desafio", "resultados", "capacidades", "recursos"],
  properties: {
    titulo: { type: "string", description: "Título específico da situação de aprendizagem, sem numeração." },
    estrategias: {
      type: "array",
      description: "Uma ou duas estratégias de aprendizagem desafiadoras.",
      items: { type: "string", enum: STRATEGIES },
    },
    contextualizacao: { type: "string", description: "3 a 5 parágrafos separados por quebra de linha." },
    desafio: { type: "string", description: "2 a 3 parágrafos começando por verbo no infinitivo." },
    resultados: { type: "array", description: "Entregas esperadas, de 4 a 7 itens.", items: { type: "string" } },
    capacidades: {
      type: "array",
      description: "Capacidades da unidade curricular com conhecimentos e critérios.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["capacidade", "conhecimentos", "criterio", "critico", "desejavel"],
        properties: {
          capacidade: { type: "string" },
          conhecimentos: { type: "string", description: "Tópicos separados por quebra de linha." },
          criterio: { type: "string", description: "Critério de avaliação verificável." },
          critico: { type: "boolean", description: "Verdadeiro apenas se o critério for crítico (mutuamente exclusivo com desejavel)." },
          desejavel: { type: "boolean", description: "Verdadeiro apenas se o critério for desejável (mutuamente exclusivo com critico)." },
        },
      },
    },
    recursos: {
      type: "object",
      additionalProperties: false,
      required: ["materialConsumo", "ferramentas", "epis", "epcs", "equipamentos", "instrumentos", "bibliografia"],
      properties: {
        materialConsumo: { type: "string" },
        ferramentas: { type: "string" },
        epis: { type: "string" },
        epcs: { type: "string" },
        equipamentos: { type: "string" },
        instrumentos: { type: "string" },
        bibliografia: { type: "string" },
      },
    },
  },
};

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

const rateHits = new Map(); // ip -> array de timestamps

function json(payload, statusCode) {
  return {
    statusCode: statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
    body: JSON.stringify(payload),
  };
}

function error(message, statusCode, detail) {
  const body = { error: { message: message } };
  if (detail) body.error.detail = detail;
  return json(body, statusCode);
}

function clientIp(event) {
  const headers = event.headers || {};
  return (
    headers["x-nf-client-connection-ip"] ||
    headers["client-ip"] ||
    (headers["x-forwarded-for"] ? String(headers["x-forwarded-for"]).split(",")[0].trim() : null) ||
    "unknown"
  );
}

function sameOrigin(event) {
  const headers = event.headers || {};
  const origin = headers.origin;
  const host = headers.host;
  if (!origin || !host) return true; // sem Origin (curl/servidor): rate limit protege
  try {
    return new URL(origin).host === host;
  } catch (_) {
    return false;
  }
}

function rateLimited(ip) {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const recent = (rateHits.get(ip) || []).filter(function (t) {
    return t > windowStart;
  });
  if (recent.length >= RATE_LIMIT_MAX) {
    rateHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  rateHits.set(ip, recent);

  if (rateHits.size > 5000) {
    rateHits.forEach(function (timestamps, key) {
      if (timestamps.every(function (t) {
        return t <= windowStart;
      })) {
        rateHits.delete(key);
      }
    });
  }
  return false;
}

function isReasoningModel(model) {
  return /^(gpt-5|o[1-9])/i.test(String(model || ""));
}

function clamp(value, min, max) {
  const number = Number(value);
  if (Number.isNaN(number)) return max / 2;
  return Math.min(max, Math.max(min, number));
}

function cleanString(value) {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
}

function buildUserPrompt(input) {
  const parts = [
    "DADOS DO PLANO",
    "Segmento: " + (input.segmento || ""),
    "Curso(s): " + (input.curso || ""),
    "Unidade(s) Curricular(es): " + (input.unidadeCurricular || ""),
    "Instrutor(a): " + (input.instrutor || ""),
  ];
  if (input.contextoAdicional) parts.push("Contexto adicional: " + input.contextoAdicional);
  parts.push(
    "Estratégia indicada pelo instrutor: " +
      (input.estrategia === "auto" ? "escolher automaticamente" : input.estrategia || "escolher automaticamente"),
    "",
    "PROBLEMÁTICA (texto do instrutor)",
    '"""',
    input.problematica || "",
    '"""',
    "",
    "DESAFIO (texto do instrutor)",
    '"""',
    input.desafio || "",
    '"""'
  );
  if (input.capacidadesInformadas) {
    parts.push("", "CAPACIDADES OFICIAIS DA UNIDADE CURRICULAR (usar exatamente estas)", '"""', input.capacidadesInformadas, '"""');
  }
  parts.push("", "Gere a situação de aprendizagem completa no formato JSON solicitado.");
  return parts.join("\n");
}

function parseContent(content) {
  let text = String(content || "").trim();
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("A resposta da IA não contém um JSON válido.");
  }
  return JSON.parse(text.slice(start, end + 1));
}

function normalizeSa(raw, input) {
  const warnings = [];
  if (!raw || typeof raw !== "object") throw new Error("A IA não retornou um objeto válido.");

  const sa = {
    titulo: cleanString(raw.titulo) || "Situação de Aprendizagem",
    estrategias: [],
    contextualizacao: cleanString(raw.contextualizacao),
    desafio: cleanString(raw.desafio),
    resultados: [],
    capacidades: [],
    recursos: {
      materialConsumo: "",
      ferramentas: "",
      epis: "",
      epcs: "",
      equipamentos: "",
      instrumentos: "",
      bibliografia: "",
    },
  };

  if (Array.isArray(raw.estrategias)) {
    raw.estrategias.forEach(function (strategy) {
      if (STRATEGIES.indexOf(strategy) !== -1 && sa.estrategias.indexOf(strategy) === -1) {
        sa.estrategias.push(strategy);
      }
    });
  }
  if (input && input.estrategia && input.estrategia !== "auto" && sa.estrategias.indexOf(input.estrategia) === -1) {
    sa.estrategias = [input.estrategia];
  }
  if (sa.estrategias.length === 0) {
    sa.estrategias = ["Projeto"];
    warnings.push("A IA não indicou uma estratégia válida; foi marcado “Projeto”.");
  }

  if (Array.isArray(raw.resultados)) {
    sa.resultados = raw.resultados.map(cleanString).filter(Boolean);
  }
  if (sa.resultados.length === 0) {
    throw new Error("A IA não retornou os resultados/entregas esperados.");
  }

  if (Array.isArray(raw.capacidades)) {
    const rawCapacidades = raw.capacidades;
    sa.capacidades = rawCapacidades
      .map(function (item) {
        return {
          capacidade: cleanString(item && item.capacidade),
          conhecimentos: cleanString(item && item.conhecimentos),
          criterio: cleanString(item && item.criterio),
          critico: Boolean(item && item.critico),
          desejavel: Boolean(item && item.desejavel),
        };
      })
      .filter(function (item) {
        return item.capacidade.length > 0;
      })
      .slice(0, 8);
    if (rawCapacidades.length > 8) {
      warnings.push("Foram mantidas apenas as oito primeiras capacidades (limite do modelo).");
    }
  }
  // Crítico e Desejável são mutuamente exclusivos; se a IA marcar os dois,
  // mantém apenas o crítico.
  var exclusivoConflito = false;
  sa.capacidades.forEach(function (capability) {
    if (capability.critico && capability.desejavel) {
      capability.desejavel = false;
      exclusivoConflito = true;
    }
  });
  if (exclusivoConflito) {
    warnings.push('Havia critérios marcados como críticos e desejáveis ao mesmo tempo; foi mantida apenas a classificação "crítico".');
  }
  if (sa.capacidades.length === 0) {
    throw new Error("A IA não retornou capacidades.");
  }
  if (sa.capacidades.length < 3) {
    warnings.push("Foram geradas menos de três capacidades; complemente na etapa de revisão.");
  }

  const recursos = raw.recursos || {};
  Object.keys(sa.recursos).forEach(function (key) {
    sa.recursos[key] = cleanString(recursos[key]);
  });

  if (sa.contextualizacao.length < 400) {
    throw new Error("A contextualização retornada ficou curta demais.");
  }
  if (sa.desafio.length < 200) {
    throw new Error("O desafio retornado ficou curto demais.");
  }

  return { sa: sa, warnings: warnings };
}

function openaiError(status, raw) {
  let detail = raw;
  try {
    detail = (JSON.parse(raw).error && JSON.parse(raw).error.message) || raw;
  } catch (_) {
    /* mantém o texto bruto */
  }
  switch (status) {
    case 401:
    case 403:
      return { message: "A chave da API configurada no servidor não é válida ou não tem permissão (contate o administrador).", status: 502, detail: detail };
    case 404:
      return { message: "Modelo não encontrado na conta do servidor.", status: 400, detail: detail };
    case 429:
      return { message: "Limite de uso/cota da OpenAI atingido na conta do servidor. Tente novamente mais tarde.", status: 429, detail: detail };
    case 400:
      return { message: "A OpenAI recusou a requisição. Verifique o modelo e os dados enviados.", status: 400, detail: detail };
    default:
      return { message: "A OpenAI está indisponível no momento. Tente novamente em instantes.", status: 502, detail: detail };
  }
}

/* ------------------------------------------------------------------ */
/* Handler                                                             */
/* ------------------------------------------------------------------ */

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return error("Use POST.", 405);
  if (!sameOrigin(event)) return error("Origem não autorizada.", 403);

  const ip = clientIp(event);
  if (rateLimited(ip)) {
    return error("Muitas solicitações. Aguarde alguns minutos e tente novamente.", 429);
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch (_) {
    return error("JSON inválido.", 400);
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return error("A chave do servidor não está configurada (variável OPENAI_API_KEY).", 500);
  }

  const model = String(body.model || "gpt-4o-mini").trim();
  if (!ALLOWED_MODELS.has(model)) {
    return error("Modelo não permitido: " + model, 400);
  }

  const input = body.input || {};
  const userPrompt = buildUserPrompt(input);
  if ((SYSTEM_PROMPT.length + userPrompt.length) > MAX_INPUT_CHARS) {
    return error("O texto de entrada é muito grande.", 413);
  }

  const reasoning = isReasoningModel(model);
  const payload = {
    model: model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "situacao_aprendizagem_ep190", strict: true, schema: SA_SCHEMA },
    },
  };
  if (reasoning) {
    payload.max_completion_tokens = 12000;
  } else {
    payload.max_tokens = 5000;
    payload.temperature = clamp(body.temperature, 0, 1);
  }

  let response;
  try {
    response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + apiKey,
      },
      body: JSON.stringify(payload),
    });
  } catch (_) {
    return error("Não foi possível acessar a OpenAI.", 502);
  }

  const raw = await response.text();
  if (!response.ok) {
    const mapped = openaiError(response.status, raw);
    return error(mapped.message, mapped.status, mapped.detail);
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch (_) {
    return error("Resposta inválida da OpenAI.", 502);
  }

  const choice = data.choices && data.choices[0];
  if (!choice) return error("A OpenAI não retornou conteúdo.", 502);
  if (choice.finish_reason === "length") {
    return error("O conteúdo excedeu o limite de tokens. Tente um texto menor ou outro modelo.", 422);
  }

  try {
    const parsed = parseContent(choice.message && choice.message.content);
    const normalized = normalizeSa(parsed, input);
    return json({ sa: normalized.sa, warnings: normalized.warnings }, 200);
  } catch (err) {
    return error(err.message || "Conteúdo inválido gerado pela IA.", 502);
  }
};
