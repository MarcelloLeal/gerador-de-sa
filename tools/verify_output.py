"""Verifica o arquivo de exemplo gerado contra o modelo original.

Uso:
    python tools/verify_output.py
"""
import sys
import zipfile
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parent.parent
ORIG = ROOT / "template" / "EP-190-modelo.xlsx"
OUT = ROOT / "exemplo" / "EP-190-exemplo-preenchido.xlsx"

problems = []


def check(condition, message):
    print(("OK   " if condition else "FAIL ") + message)
    if not condition:
        problems.append(message)


def main() -> None:
    orig_z = zipfile.ZipFile(ORIG)
    out_z = zipfile.ZipFile(OUT)

    for name in [
        "xl/media/image1.png",
        "xl/drawings/drawing1.xml",
        "xl/drawings/drawing2.xml",
        "xl/drawings/drawing3.xml",
    ]:
        check(name in out_z.namelist(), f"preservado: {name}")
    check(
        orig_z.read("xl/media/image1.png") == out_z.read("xl/media/image1.png"),
        "logotipo idêntico",
    )

    wb_o = load_workbook(ORIG)
    wb_n = load_workbook(OUT)
    check(wb_o.sheetnames == wb_n.sheetnames, f"abas: {wb_n.sheetnames}")

    for sheet in wb_o.sheetnames:
        check(
            [str(r) for r in wb_o[sheet].merged_cells.ranges]
            == [str(r) for r in wb_n[sheet].merged_cells.ranges],
            f"mesclagens preservadas em {sheet}",
        )

    fl1 = wb_n["FL_1"]
    expected_fl1 = {
        "F7": "Indústria",
        "F8": "Manutenção de Sistemas Hidráulicos e Pneumáticos",
        "F9": "Técnico em Mecânica",
        "F10": "Prof. Exemplo da Silva",
    }
    for ref, value in expected_fl1.items():
        check(fl1[ref].value == value, f"FL_1 {ref} = {value!r}")

    check(fl1["C14"].value in (None, ""), "C14 (Situação-problema) desmarcada")
    check(fl1["E14"].value in (None, ""), "E14 (Estudo de Caso) desmarcada")
    check(fl1["G14"].value == "X", "G14 (Projeto) marcada")
    check(fl1["I14"].value == "X", "I14 (Pesquisa Aplicada) marcada")
    check(len(fl1["B19"].value or "") > 1200, "B19 contextualização")
    check(len(fl1["B22"].value or "") > 700, "B22 desafio")
    check((fl1["B25"].value or "").startswith("1. "), "B25 resultados numerados")
    check(fl1.row_dimensions[19].height >= 330, "altura da linha 19")

    fl2 = wb_n["FL_2"]
    check(fl2["B9"].value.startswith("Executar o diagnóstico"), "FL_2 B9 capacidade")
    check("Princípios de hidráulica" in (fl2["C9"].value or ""), "FL_2 C9 conhecimentos")
    check((fl2["D9"].value or "").startswith("O diagnóstico"), "FL_2 D9 critério")
    check(fl2["E9"].value == "X" and fl2["F9"].value in (None, ""), "FL_2 marcadores E9/F9")
    check(fl2["C47"].value.startswith("Estopa"), "FL_2 C47 material de consumo")
    check(fl2["C53"].value.count("\n") >= 2, "FL_2 C53 bibliografia com 3 linhas")
    check(fl2["C56"].value == "09/12/2026", "FL_2 C56 data")
    check(fl2["C57"].value == "Prof. Exemplo da Silva", "FL_2 C57 responsável")
    check(fl2["C59"].value == "10/12/2026", "FL_2 C59 data de validação")
    check(fl2["C60"].value == "Maria Validadora", "FL_2 C60 validador")
    check(fl2.row_dimensions[9].height > 22.5, "altura da linha 9 ajustada")
    check(fl2["C53"].alignment.wrap_text is True, "C53 com quebra de linha")
    check(fl2["C53"].alignment.vertical == "top", "C53 alinhada ao topo")

    check(fl1["B6"].value == wb_o["FL_1"]["B6"].value, "título B6 intacto")
    check(fl2["B46"].value == wb_o["FL_2"]["B46"].value, "cabeçalho de recursos intacto")
    check(fl2["B62"].value == wb_o["FL_2"]["B62"].value, "rodapé normativo intacto")

    print("\nRESULTADO:", "TUDO OK" if not problems else f"{len(problems)} FALHA(S)")
    sys.exit(0 if not problems else 1)


if __name__ == "__main__":
    main()
