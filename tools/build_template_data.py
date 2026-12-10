"""Gera assets/js/template-data.js com o modelo EP-190 embutido em base64.

Uso:
    python tools/build_template_data.py
"""
from pathlib import Path
import base64
import textwrap

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "template" / "EP-190-modelo.xlsx"
OUT = ROOT / "assets" / "js" / "template-data.js"


def main() -> None:
    data = TEMPLATE.read_bytes()
    b64 = base64.b64encode(data).decode("ascii")
    chunks = textwrap.wrap(b64, 100)
    js = (
        "/* Gerado automaticamente por tools/build_template_data.py — não editar à mão.\n"
        "   Modelo EP-190 embutido em base64 para que o app funcione também via file://. */\n"
        "window.EP190_TEMPLATE_BASE64 = [\n"
        + ",\n".join(f'  "{c}"' for c in chunks)
        + "\n].join(\"\");\n"
    )
    OUT.write_text(js, encoding="utf-8")
    print(f"OK: {OUT} ({OUT.stat().st_size} bytes, modelo {len(data)} bytes)")


if __name__ == "__main__":
    main()
