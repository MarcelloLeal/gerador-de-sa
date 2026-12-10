/*!
 * EP-190 Filler — preenche o modelo oficial sem perder formatação.
 *
 * Estratégia: em vez de reconstruir a planilha (o que descartaria logotipo,
 * estilos, mesclagens e configuração de impressão), editamos apenas o XML das
 * células que recebem conteúdo. Todo o restante do pacote .xlsx permanece
 * intacto.
 *
 * Uso no navegador:
 *   const bytes = await EP190Filler.fill(templateUint8, data, JSZip);
 * Uso em Node (testes):
 *   const { fill } = require("./filler.js");
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.EP190Filler = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";

  const SHEET_FL1 = "FL_1";
  const SHEET_FL2 = "FL_2";

  const STRATEGY_CELLS = {
    "situacao-problema": "C14",
    "estudo de caso": "E14",
    projeto: "G14",
    "pesquisa aplicada": "I14",
  };

  const MAX_CAPACIDADES = 8;
  const MAX_CELL_CHARS = 32000;

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */

  function normalizeText(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/\r\n?/g, "\n")
      // remove caracteres de controle que o XML não aceita
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
      .trim();
  }

  function normalizeKey(value) {
    return normalizeText(value)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function parseXml(text, label) {
    const doc = new DOMParser().parseFromString(text, "application/xml");
    const err = doc.getElementsByTagName("parsererror")[0];
    if (err) {
      throw new Error("Falha ao interpretar " + label + ": " + err.textContent.slice(0, 300));
    }
    return doc;
  }

  function xmlText(doc) {
    return new XMLSerializer().serializeToString(doc);
  }

  function rowsOf(doc) {
    const sheetData = doc.getElementsByTagNameNS(NS, "sheetData")[0];
    if (!sheetData) throw new Error("Planilha sem elemento sheetData.");
    return sheetData.getElementsByTagNameNS(NS, "row");
  }

  function findRow(doc, rowNumber) {
    const rows = rowsOf(doc);
    const target = String(rowNumber);
    for (let i = 0; i < rows.length; i += 1) {
      if (rows[i].getAttribute("r") === target) return rows[i];
    }
    return null;
  }

  function findCell(row, ref) {
    const cells = row.getElementsByTagNameNS(NS, "c");
    for (let i = 0; i < cells.length; i += 1) {
      if (cells[i].getAttribute("r") === ref) return cells[i];
    }
    return null;
  }

  function requireCell(doc, ref) {
    const rowNumber = parseInt(ref.replace(/^[A-Z]+/, ""), 10);
    const row = findRow(doc, rowNumber);
    if (!row) throw new Error("Linha " + rowNumber + " não encontrada no modelo.");
    const cell = findCell(row, ref);
    if (!cell) throw new Error("Célula " + ref + " não encontrada no modelo.");
    return cell;
  }

  /** Substitui o conteúdo da célula por texto inline (sem tocar no estilo). */
  function setCellText(doc, ref, rawValue) {
    const cell = requireCell(doc, ref);
    let text = normalizeText(rawValue);
    if (text.length > MAX_CELL_CHARS) text = text.slice(0, MAX_CELL_CHARS - 1) + "…";

    while (cell.firstChild) cell.removeChild(cell.firstChild);
    cell.removeAttribute("t");

    if (text === "") return;

    cell.setAttribute("t", "inlineStr");
    const is = doc.createElementNS(NS, "is");
    const t = doc.createElementNS(NS, "t");
    t.setAttribute("xml:space", "preserve");
    t.textContent = text;
    is.appendChild(t);
    cell.appendChild(is);
  }

  function setRowHeight(doc, rowNumber, height) {
    const row = findRow(doc, rowNumber);
    if (!row) return;
    const rounded = Math.round(height * 100) / 100;
    row.setAttribute("ht", String(rounded));
    row.setAttribute("customHeight", "1");
  }

  function estimateHeight(text, charsPerLine, lineHeight, min, max, padding) {
    const normalized = normalizeText(text);
    if (!normalized) return min;
    let lines = 0;
    normalized.split("\n").forEach(function (paragraph) {
      lines += Math.max(1, Math.ceil(paragraph.length / charsPerLine));
    });
    const needed = lines * lineHeight + (padding === undefined ? 6 : padding);
    return Math.min(max, Math.max(min, needed));
  }

  /* ------------------------------------------------------------------ */
  /* Estilos: cria uma variante com quebra de linha para textos longos   */
  /* ------------------------------------------------------------------ */

  function cloneWrappingStyle(stylesDoc, styleIndex, options) {
    const opts = options || {};
    const cellXfs = stylesDoc.getElementsByTagNameNS(NS, "cellXfs")[0];
    if (!cellXfs) return styleIndex;
    const xfs = cellXfs.getElementsByTagNameNS(NS, "xf");
    const base = xfs[styleIndex];
    if (!base) return styleIndex;

    const existingAlignment = base.getElementsByTagNameNS(NS, "alignment")[0];
    if (!opts.force && existingAlignment && existingAlignment.getAttribute("wrapText") === "1") {
      return styleIndex;
    }

    const clone = base.cloneNode(true);
    clone.setAttribute("applyAlignment", "1");

    let alignment = clone.getElementsByTagNameNS(NS, "alignment")[0];
    if (!alignment) {
      alignment = stylesDoc.createElementNS(NS, "alignment");
      clone.insertBefore(alignment, clone.firstChild);
    }
    alignment.setAttribute("wrapText", "1");
    if (opts.horizontal) alignment.setAttribute("horizontal", opts.horizontal);
    if (opts.vertical) alignment.setAttribute("vertical", opts.vertical);

    const newIndex = xfs.length;
    cellXfs.appendChild(clone);
    cellXfs.setAttribute("count", String(cellXfs.getElementsByTagNameNS(NS, "xf").length));
    return newIndex;
  }

  function applyStyle(doc, ref, styleIndex) {
    const cell = requireCell(doc, ref);
    cell.setAttribute("s", String(styleIndex));
  }

  function ensureCellWrap(doc, ref, stylesDoc, cache) {
    const cell = requireCell(doc, ref);
    const current = parseInt(cell.getAttribute("s") || "0", 10);
    if (!Object.prototype.hasOwnProperty.call(cache, current)) {
      cache[current] = cloneWrappingStyle(stylesDoc, current, {});
    }
    if (cache[current] !== current) {
      cell.setAttribute("s", String(cache[current]));
    }
  }

  /* ------------------------------------------------------------------ */
  /* Descoberta dos arquivos das planilhas dentro do pacote              */
  /* ------------------------------------------------------------------ */

  async function readSheetPaths(zip, sheetNames) {
    const wbFile = zip.file("xl/workbook.xml");
    const relsFile = zip.file("xl/_rels/workbook.xml.rels");
    if (!wbFile || !relsFile) throw new Error("Pacote .xlsx inválido (workbook ausente).");

    const wbDoc = parseXml(await wbFile.async("string"), "workbook.xml");
    const relsDoc = parseXml(await relsFile.async("string"), "workbook.xml.rels");

    const rels = {};
    const relNodes = relsDoc.getElementsByTagNameNS(PKG_REL_NS, "Relationship");
    for (let i = 0; i < relNodes.length; i += 1) {
      rels[relNodes[i].getAttribute("Id")] = relNodes[i].getAttribute("Target");
    }

    const result = {};
    const sheets = wbDoc.getElementsByTagNameNS(NS, "sheet");
    for (let i = 0; i < sheets.length; i += 1) {
      const name = sheets[i].getAttribute("name");
      if (sheetNames.indexOf(name) === -1) continue;
      const rid = sheets[i].getAttributeNS(REL_NS, "id") || sheets[i].getAttribute("r:id");
      let target = rels[rid];
      if (!target) throw new Error("Relacionamento não encontrado para a aba " + name + ".");
      target = target.replace(/^\.\//, "").replace(/^\/?xl\//, "").replace(/^\/+/, "");
      result[name] = "xl/" + target;
    }

    sheetNames.forEach(function (name) {
      if (!result[name]) throw new Error("A aba " + name + " não existe no modelo.");
    });
    return result;
  }

  /* ------------------------------------------------------------------ */
  /* Preenchimento                                                       */
  /* ------------------------------------------------------------------ */

  function formatResultados(items) {
    const list = (items || []).map(normalizeText).filter(Boolean);
    return list
      .map(function (item, index) {
        const clean = item.replace(/^\s*\d+[.)\-]\s*/, "");
        return (index + 1) + ". " + clean;
      })
      .join("\n");
  }

  function strategiesToCells(strategies) {
    const selected = {};
    (strategies || []).forEach(function (strategy) {
      const key = normalizeKey(strategy);
      if (STRATEGY_CELLS[key]) selected[STRATEGY_CELLS[key]] = true;
    });
    return selected;
  }

  function buildFl1(doc, data) {
    const sa = data.sa;

    setCellText(doc, "F7", data.segmento);
    setCellText(doc, "F8", data.unidadeCurricular);
    setCellText(doc, "F9", data.curso);
    setCellText(doc, "F10", data.instrutor);

    const selected = strategiesToCells(sa.estrategias);
    ["C14", "E14", "G14", "I14"].forEach(function (ref) {
      setCellText(doc, ref, selected[ref] ? "X" : "");
    });

    setCellText(doc, "B19", sa.contextualizacao);
    setCellText(doc, "B22", sa.desafio);
    setCellText(doc, "B25", formatResultados(sa.resultados));

    setRowHeight(doc, 19, estimateHeight(sa.contextualizacao, 165, 11, 330, 720, 10));
    setRowHeight(doc, 22, estimateHeight(sa.desafio, 165, 11, 330, 720, 10));
    setRowHeight(doc, 25, estimateHeight(formatResultados(sa.resultados), 165, 11, 330, 720, 10));
  }

  function buildFl2(doc, data, stylesDoc) {
    const sa = data.sa;
    const capacidades = (sa.capacidades || []).slice(0, MAX_CAPACIDADES);
    const wrapCache = {};

    capacidades.forEach(function (capability, index) {
      const rowNumber = 9 + index;
      setCellText(doc, "B" + rowNumber, capability.capacidade);
      setCellText(doc, "C" + rowNumber, capability.conhecimentos);
      setCellText(doc, "D" + rowNumber, capability.criterio);
      setCellText(doc, "E" + rowNumber, capability.critico ? "X" : "");
      setCellText(doc, "F" + rowNumber, capability.desejavel ? "X" : "");

      // As linhas 11–44 do modelo não têm quebra de linha no estilo original;
      // sem isso, textos longos são cortados na impressão.
      ["B", "C", "D"].forEach(function (column) {
        ensureCellWrap(doc, column + rowNumber, stylesDoc, wrapCache);
      });

      const height = Math.max(
        estimateHeight(capability.capacidade, 52, 11.2, 22.5, 130),
        estimateHeight(capability.conhecimentos, 52, 11.2, 22.5, 130),
        estimateHeight(capability.criterio, 42, 11.2, 22.5, 130)
      );
      setRowHeight(doc, rowNumber, height);
    });

    // Recursos (linhas 47 a 53, mescladas C:F)
    const recursos = sa.recursos || {};
    const resourceMap = [
      ["C47", "materialConsumo"],
      ["C48", "ferramentas"],
      ["C49", "epis"],
      ["C50", "epcs"],
      ["C51", "equipamentos"],
      ["C52", "instrumentos"],
      ["C53", "bibliografia"],
    ];

    // Células C47..C53 usam o estilo 45 (sem quebra). Criamos uma variante
    // com wrapText para que bibliografia e listas longas não sejam cortadas.
    const wrapStyle = cloneWrappingStyle(stylesDoc, 45, { force: true, horizontal: "left", vertical: "top" });

    resourceMap.forEach(function (entry) {
      const ref = entry[0];
      const key = entry[1];
      const value = normalizeText(recursos[key]);
      setCellText(doc, ref, value);
      if (value) {
        applyStyle(doc, ref, wrapStyle);
        const rowNumber = parseInt(ref.replace(/^[A-Z]+/, ""), 10);
        setRowHeight(doc, rowNumber, estimateHeight(value, 120, 11.2, 19.5, 90));
      }
    });

    setCellText(doc, "C56", data.data);
    setCellText(doc, "C57", data.instrutor);
    setCellText(doc, "C59", data.dataValidacao);
    setCellText(doc, "C60", data.responsavelValidacao);
  }

  /**
   * Preenche o modelo.
   * @param {Uint8Array|ArrayBuffer} templateBytes bytes do .xlsx original
   * @param {object} data dados do plano e conteúdo gerado
   * @param {object} JSZip biblioteca JSZip (injetada)
   * @returns {Promise<Uint8Array>} novo .xlsx
   */
  async function fill(templateBytes, data, JSZip, options) {
    if (!JSZip) throw new Error("JSZip não foi carregado.");
    if (!data || !data.sa) throw new Error("Dados da situação de aprendizagem ausentes.");
    const sa = data.sa;
    if (!Array.isArray(sa.capacidades) || sa.capacidades.length === 0) {
      throw new Error("A situação de aprendizagem não possui capacidades.");
    }
    if (sa.capacidades.length > MAX_CAPACIDADES) {
      throw new Error("O modelo comporta no máximo " + MAX_CAPACIDADES + " capacidades.");
    }

    const zip = await JSZip.loadAsync(templateBytes);
    const paths = await readSheetPaths(zip, [SHEET_FL1, SHEET_FL2]);

    const fl1Doc = parseXml(await zip.file(paths[SHEET_FL1]).async("string"), SHEET_FL1);
    const fl2Doc = parseXml(await zip.file(paths[SHEET_FL2]).async("string"), SHEET_FL2);
    const stylesDoc = parseXml(await zip.file("xl/styles.xml").async("string"), "styles.xml");

    buildFl1(fl1Doc, data);
    buildFl2(fl2Doc, data, stylesDoc);

    zip.file(paths[SHEET_FL1], xmlText(fl1Doc));
    zip.file(paths[SHEET_FL2], xmlText(fl2Doc));
    zip.file("xl/styles.xml", xmlText(stylesDoc));

    const output = await zip.generateAsync({
      type: "uint8array",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });

    if (options && typeof options.onWarning === "function") {
      const estrategias = (sa.estrategias || []).length;
      if (estrategias === 0) options.onWarning("Nenhuma estratégia foi marcada na planilha.");
    }
    return output;
  }

  return {
    fill: fill,
    _internals: {
      normalizeText: normalizeText,
      estimateHeight: estimateHeight,
      strategiesToCells: strategiesToCells,
    },
  };
});
