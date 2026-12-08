"""Turn a report into files."""
import csv
import io
import json
import threading
from xml.sax.saxutils import escape

import matplotlib
import numpy as np
from matplotlib.figure import Figure
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

GREEN = "#047857"
# A server draws to memory, never to a window. Matplotlib is also not
# thread-safe, so only one chart is drawn at a time.
matplotlib.use("Agg")
DRAWING = threading.Lock()


def charts(report: dict) -> dict:
    return {c["id"]: c for s in report["sections"] for c in s["charts"]}


def _figure(chart: dict) -> Figure:
    figure = Figure(figsize=(8, 4.5), layout="constrained")  # constrained: labels never overlap the title
    axes = figure.subplots()
    labels, values = chart["labels"], chart["values"]
    if chart["kind"] == "bar":
        axes.bar_label(axes.bar(range(len(values)), values, color=GREEN), fmt="%.3g")
        axes.set_xticks(range(len(labels)), labels, rotation=20, ha="right")
    elif chart["kind"] == "hbar":
        axes.barh(labels, values, color=[GREEN if v >= 0 else "#d97706" for v in values])
        axes.invert_yaxis()
        axes.axvline(0, color="black", linewidth=0.8)
    elif chart["kind"] == "histogram":
        widths = [b - a for a, b in zip(labels, labels[1:])]
        axes.bar(labels[:-1], values, width=widths, align="edge", color=GREEN, edgecolor="white")
        axes.set_ylabel("Students")
    elif chart["kind"] == "summary":
        spread = np.random.default_rng(0)  # fixed, so the same data draws the same picture
        for row, points in enumerate(values):
            colours = ["#9ca3af" if v is None else matplotlib.colormaps["viridis_r"](v) for _, v in points]
            axes.scatter([x for x, _ in points], row + spread.uniform(-0.25, 0.25, len(points)), c=colours, s=10)
        axes.set_yticks(range(len(labels)), labels)
        axes.invert_yaxis()
        axes.axvline(0, color="black", linewidth=0.8)
        axes.set_xlabel("Percentage points")
    elif chart["kind"] == "box":
        axes.boxplot(values, tick_labels=labels)
    elif chart["kind"] == "scatter":
        axes.scatter(*zip(*values), s=8, alpha=0.4, color=GREEN)
        axes.set_xlabel(labels[0])
        axes.set_ylabel(labels[1])
    else:  # heatmap
        peak = max(abs(v) for row in values for v in row) or 1
        signed = min(map(min, values)) < 0  # correlations: two colours, centred on zero
        axes.imshow(values, cmap="PRGn" if signed else "Greens", vmin=-peak if signed else 0, vmax=peak)
        axes.set_xticks(range(len(labels)), labels, rotation=30, ha="right")
        axes.set_yticks(range(len(labels)), labels)
        for i, row in enumerate(values):
            for j, v in enumerate(row):
                axes.text(j, i, v, ha="center", va="center", color="white" if abs(v) > 0.6 * peak else "black")
    axes.set_title(chart["title"])
    return figure


def png(chart: dict) -> bytes:
    out = io.BytesIO()
    with DRAWING:
        _figure(chart).savefig(out, format="png", dpi=130)
    return out.getvalue()


def to_json(report: dict) -> bytes:
    return json.dumps(report, indent=2, ensure_ascii=False).encode()


def to_csv(report: dict) -> bytes:
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerows([[report["title"]], ["Generated", report["generated_at"]], [report["notice"]]])
    for s in report["sections"]:
        writer.writerows([[], [s["heading"]], *([p] for p in s["paragraphs"])])
        for t in s["tables"]:
            writer.writerows([[], [t["title"]], t["columns"], *t["rows"]])
    return out.getvalue().encode("utf-8-sig")  # the BOM makes Excel read UTF-8


def to_xlsx(report: dict) -> bytes:
    book = Workbook()
    about = book.active
    about.title = "About"
    about.column_dimensions["A"].width = 120
    for line in [report["title"], f"Generated {report['generated_at']}", report["notice"]]:
        about.append([line])
    for s in report["sections"]:
        about.append([])
        about.append([s["heading"]])
        about.cell(about.max_row, 1).font = Font(bold=True)
        for p in s["paragraphs"]:
            about.append([p])
            about.cell(about.max_row, 1).alignment = Alignment(wrap_text=True)
        for t in s["tables"]:
            # Sheet names: at most 31 characters, unique, without []:*?/\
            sheet = book.create_sheet(f"{len(book.sheetnames)} {t['title']}"[:31].translate(str.maketrans("[]:*?/\\", "       ")))
            sheet.append(t["columns"])
            for cell in sheet[1]:
                cell.font = Font(bold=True)
                sheet.column_dimensions[cell.column_letter].width = 24
            for row in t["rows"]:
                sheet.append(row)
    out = io.BytesIO()
    book.save(out)
    return out.getvalue()


def to_pdf(report: dict) -> bytes:
    out = io.BytesIO()
    styles = getSampleStyleSheet()
    document = SimpleDocTemplate(out, pagesize=landscape(A4), title=report["title"])

    def text(value, style="BodyText"):
        return Paragraph(escape(str(value)), styles[style])

    story = [text(report["title"], "Title"), text(f"Generated {report['generated_at']}"), text(report["notice"], "Heading3")]
    for s in report["sections"]:
        blocks = []
        for t in s["tables"]:
            cells = [[text(v) for v in row] for row in [t["columns"], *t["rows"]]]
            grid = Table(cells, colWidths=[document.width / len(t["columns"])] * len(t["columns"]), repeatRows=1)
            grid.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                                      ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#d1fae5")),
                                      ("VALIGN", (0, 0), (-1, -1), "TOP")]))
            blocks.append([text(t["title"], "Heading2"), grid])
        for c in s["charts"]:
            blocks.append([Spacer(1, 12), Image(io.BytesIO(png(c)), width=576, height=324)])
        # A heading stays on the same page as what follows it.
        opening = [text(s["heading"], "Heading1"), *(text(p) for p in s["paragraphs"])]
        first = blocks.pop(0) if blocks else []
        story += [KeepTogether(opening + first), *(KeepTogether(b) for b in blocks)]
    document.build(story)
    return out.getvalue()


FORMATS = {
    "pdf": (to_pdf, "application/pdf"),
    "xlsx": (to_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    "csv": (to_csv, "text/csv; charset=utf-8"),
    "json": (to_json, "application/json"),
}
