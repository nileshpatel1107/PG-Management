import { labelMonth } from "../rent/format";
import { rate } from "./model";

function sections(report) {
  if (report.sections) return report.sections;
  const { rows, methods, trend, all } = report;
  const beds = (r) => [r.capacity, r.occupied, r.vacant, r.occupancy];
  return [
    [
      "Summary",
      ["Revenue (INR)", "Receipts", "Beds", "Occupied", "Vacant", "Occupancy"],
      [[all.revenue, all.receipts, ...beds(all)]],
    ],
    [
      "Properties",
      [
        "Property",
        "Revenue (INR)",
        "Receipts",
        "Beds",
        "Occupied",
        "Vacant",
        "Occupancy",
      ],
      rows.map((r) => [r.name, r.revenue, r.receipts, ...beds(r)]),
    ],
    [
      "Rooms",
      ["Property", "Room", "Beds", "Occupied", "Vacant", "Occupancy"],
      rows.flatMap((p) => p.rooms.map((r) => [p.name, r.room, ...beds(r)])),
    ],
    [
      "Payment methods",
      ["Method", "Receipts", "Revenue (INR)"],
      methods.map((m) => [m.method, m.count, m.amount]),
    ],
    [
      "Revenue trend",
      ["Month", "Revenue (INR)"],
      trend.map((t) => [labelMonth(t.month), t.amount]),
    ],
  ];
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const note =
  "Revenue includes rent received during the month, including payments for earlier months.";
async function excel(report) {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  book.creator = "PGMS";
  for (const [title, head, rows] of sections(report)) {
    const sheet = book.addWorksheet(title, {
      views: [{ state: "frozen", ySplit: 4 }],
    });
    sheet.columns = head.map((h) => ({ width: h === "Property" ? 38 : 22 }));
    [
      report.month + "  /  " + report.scope,
      report.intro || note,
      report.note,
    ].forEach((text, i) => {
      sheet.mergeCells(i + 1, 1, i + 1, head.length);
      const cell = sheet.getCell(i + 1, 1);
      cell.value = text;
      cell.font = {
        bold: i === 0,
        size: i === 0 ? 14 : 10,
        color: { argb: "FF3730A3" },
      };
      cell.alignment = { wrapText: true, vertical: "middle" };
      sheet.getRow(i + 1).height = i === 0 ? 44 : 32;
    });
    const header = sheet.addRow(head);
    header.height = 22;
    header.eachCell((c) => {
      c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF4338CA" },
      };
    });
    for (const row of rows) {
      const line = sheet.addRow(row.map((v) => v ?? "N/A"));
      line.eachCell((cell, n) => {
        const h = head[n - 1];
        if (h === "Occupancy") cell.numFmt = "0.0%";
        if (h.endsWith("(INR)")) cell.numFmt = "#,##0.00";
        cell.alignment = { wrapText: true, vertical: "middle" };
      });
    }
    if (!rows.length)
      sheet.addRow([
        title === "Rooms" && !report.tracked ? "Not tracked" : "No records",
      ]);
    if (rows.length)
      sheet.autoFilter = {
        from: { row: 4, column: 1 },
        to: { row: 4, column: head.length },
      };
  }
  return new Blob([await book.xlsx.writeBuffer()], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

async function pdf(report) {
  const [{ default: printer }, { default: fonts }] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts"),
  ]);
  printer.addVirtualFileSystem(fonts);
  const content = [
    {
      text: "PGMS     /     " + (report.title || "MONTHLY REPORT"),
      color: "#4f46e5",
      bold: true,
      characterSpacing: 1.2,
    },
    {
      text: report.month + "  /  " + report.scope,
      fontSize: 19,
      bold: true,
      margin: [0, 6, 0, 8],
    },
    { text: report.intro || note },
    { text: report.note, margin: [0, 4, 0, 5] },
  ];
  for (const [title, head, rows] of sections(report)) {
    content.push({
      text: title,
      bold: true,
      fontSize: 12,
      margin: [0, 14, 0, 6],
      headlineLevel: 1,
    });
    if (!rows.length) {
      content.push({
        text:
          title === "Rooms" && !report.tracked ? "Not tracked" : "No records",
        color: "#64748b",
      });
      continue;
    }
    const widths = head.map((h) =>
      h === "Property" ? 125 : h.endsWith("(INR)") ? 87 : "*",
    );
    content.push({
      table: {
        headerRows: 1,
        keepWithHeaderRows: 1,
        dontBreakRows: true,
        widths,
        body: [
          head.map((text) => ({
            text,
            bold: true,
            color: "white",
            fillColor: "#4338ca",
          })),
          ...rows.map((row, index) =>
            row.map((v, i) => ({
              text:
                head[i] === "Occupancy"
                  ? rate(v)
                  : v == null
                    ? "N/A"
                    : head[i].endsWith("(INR)")
                      ? v.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })
                      : String(v),
              fillColor: index % 2 ? "#ffffff" : "#f1f5f9",
            })),
          ),
        ],
      },
      layout: "noBorders",
    });
  }
  return printer
    .createPdf({
      pageSize: "A4",
      pageOrientation: report.sections ? "landscape" : "portrait",
      pageMargins: [34, 38, 34, 42],
      defaultStyle: { fontSize: 9, color: "#1e293b", lineHeight: 1.35 },
      footer: (page, count) => ({
        text:
          "PGMS    /    " +
          report.month +
          "                                    " +
          page +
          " of " +
          count,
        alignment: "center",
        fontSize: 8,
        color: "#64748b",
      }),
      pageBreakBefore: (node, container) =>
        node.headlineLevel === 1 && !container.getFollowingNodesOnPage().length,
      content,
    })
    .getBlob();
}

export async function exportReport(report, format) {
  const blob = await (format === "pdf" ? pdf(report) : excel(report));
  const scope = report.scope.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 64);
  download(
    blob,
    "PGMS-" + report.period.slice(0, 7) + "-" + scope + "." + format,
  );
}
