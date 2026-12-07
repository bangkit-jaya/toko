import type { ReportData, ReportDetailRow } from "../types";
import { formatDate, formatTime, rupiah } from "./warung";

interface PdfPage {
  bytes: Uint8Array;
  width: number;
  height: number;
  pageWidthPt?: number;
  pageHeightPt?: number;
}

function pdfTextBytes(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    bytes[index] = text.charCodeAt(index);
  }
  return bytes;
}

function createPdfBlob(pages: PdfPage[]): Blob {
  const chunks: BlobPart[] = [];
  const offsets: number[] = [0];
  let byteLength = 0;
  const appendBytes = (bytes: Uint8Array) => {
    chunks.push(bytes as unknown as BlobPart);
    byteLength += bytes.length;
  };
  const appendText = (text: string) => appendBytes(pdfTextBytes(text));
  const appendObject = (number: number, parts: Array<string | Uint8Array>) => {
    offsets[number] = byteLength;
    appendText(`${number} 0 obj\n`);
    parts.forEach((part) => (typeof part === "string" ? appendText(part) : appendBytes(part)));
    appendText("\nendobj\n");
  };

  appendText("%PDF-1.4\n");
  appendObject(1, ["<< /Type /Catalog /Pages 2 0 R >>"]);
  const pageObjectIds = pages.map((_, index) => 3 + index * 3);
  appendObject(2, [
    `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`,
  ]);
  pages.forEach((page, index) => {
    const pageObjectId = pageObjectIds[index];
    const imageObjectId = pageObjectId + 1;
    const contentObjectId = pageObjectId + 2;
    const wPt = (page.pageWidthPt ?? 595.28).toFixed(2);
    const hPt = (page.pageHeightPt ?? 841.89).toFixed(2);
    appendObject(pageObjectId, [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] `,
      `/Resources << /XObject << /Im0 ${imageObjectId} 0 R >> >> /Contents ${contentObjectId} 0 R >>`,
    ]);
    appendObject(imageObjectId, [
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} `,
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`,
      page.bytes,
      "\nendstream",
    ]);
    const pageContent = `q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im0 Do\nQ`;
    appendObject(contentObjectId, [
      `<< /Length ${pageContent.length} >>\nstream\n${pageContent}\nendstream`,
    ]);
  });

  const crossReferenceOffset = byteLength;
  const objectCount = 2 + pages.length * 3;
  appendText(`xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`);
  for (let number = 1; number <= objectCount; number += 1) {
    appendText(`${String(offsets[number]).padStart(10, "0")} 00000 n \n`);
  }
  appendText(
    `trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${crossReferenceOffset}\n%%EOF`
  );
  return new Blob(chunks, { type: "application/pdf" });
}

function drawReportPdfHeader(
  context: CanvasRenderingContext2D,
  report: ReportData,
  logo: HTMLImageElement,
  continuation: boolean
) {
  const logoSize = continuation ? 78 : 96;
  const logoY = continuation ? 38 : 45;
  const titleX = continuation ? 180 : 205;
  context.drawImage(logo, 270, 205, 485, 485, 80, logoY, logoSize, logoSize);
  context.fillStyle = "#1d4ed8";
  context.font = `bold ${continuation ? 28 : 30}px Arial`;
  context.fillText("PD BANGKIT JAYA", titleX, continuation ? 68 : 78);
  context.fillStyle = "#20242f";
  context.font = `bold ${continuation ? 23 : 25}px Arial`;
  context.fillText(
    continuation ? "Rincian Barang (Lanjutan)" : report.title,
    titleX,
    continuation ? 103 : 116
  );
  context.fillStyle = "#606a7c";
  context.font = `${continuation ? 17 : 18}px Arial`;
  context.fillText(report.periodLabel, titleX, continuation ? 132 : 148);
  context.strokeStyle = "#1d4ed8";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(80, continuation ? 160 : 180);
  context.lineTo(1160, continuation ? 160 : 180);
  context.stroke();
}

function drawReportPdfTableHeader(context: CanvasRenderingContext2D, y: number) {
  context.fillStyle = "#eaf2ff";
  context.fillRect(80, y, 1080, 42);
  context.fillStyle = "#344054";
  context.font = "bold 16px Arial";
  context.fillText("TANGGAL", 90, y + 27);
  context.fillText("JENIS", 245, y + 27);
  context.fillText("BARANG / KEPERLUAN", 350, y + 27);
  context.fillText("JUMLAH", 730, y + 27);
  context.fillText("HARGA SATUAN", 855, y + 27);
  context.fillText("TOTAL", 1030, y + 27);
}

function drawReportPdfDetail(
  context: CanvasRenderingContext2D,
  detail: ReportDetailRow,
  y: number,
  index: number
) {
  if (detail.type === "Bon") {
    context.fillStyle = "#fff8df";
    context.fillRect(80, y, 1080, 48);
  } else if (detail.type === "Pengeluaran") {
    context.fillStyle = "#fff3f1";
    context.fillRect(80, y, 1080, 48);
  } else if (index % 2 === 1) {
    context.fillStyle = "#f8faff";
    context.fillRect(80, y, 1080, 48);
  }
  context.fillStyle = "#354052";
  context.font = "16px Arial";
  context.fillText(`${formatDate(detail.date)} ${formatTime(detail.date)}`, 90, y + 29, 145);
  if (detail.type === "Bon") {
    context.fillStyle = "#946c00";
    context.fillRect(238, y + 10, 78, 28);
    context.fillStyle = "#ffffff";
    context.font = "bold 15px Arial";
    context.fillText("BON", 254, y + 29, 55);
  } else {
    context.fillStyle = detail.type === "Pengeluaran" ? "#d94841" : "#27875e";
    context.font = "bold 16px Arial";
    context.fillText(detail.type, 245, y + 29, 95);
  }
  context.fillStyle = "#354052";
  context.font = "16px Arial";
  context.fillText(detail.name, 350, y + 29, 365);
  context.fillText(
    `${Number(detail.quantity).toLocaleString("id-ID")} ${detail.unit}`,
    730,
    y + 29,
    115
  );
  context.fillText(rupiah(detail.price), 855, y + 29, 165);
  context.font = "bold 16px Arial";
  context.fillText(rupiah(detail.total), 1030, y + 29, 125);
  context.strokeStyle = "#e5eaf2";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(80, y + 48);
  context.lineTo(1160, y + 48);
  context.stroke();
}

function renderReportPdfCanvas(
  report: ReportData,
  logo: HTMLImageElement,
  details: ReportDetailRow[],
  pageIndex: number,
  pageCount: number
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 1240;
  canvas.height = 1754;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas tidak tersedia untuk membuat PDF.");

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const continuation = pageIndex > 0;
  drawReportPdfHeader(context, report, logo, continuation);
  let tableHeaderY: number;
  let firstRowY: number;
  if (continuation) {
    tableHeaderY = 190;
    firstRowY = 240;
  } else {
    context.font = "bold 19px Arial";
    context.fillStyle = "#27875e";
    context.fillText(`Total masuk: ${rupiah(report.income)}`, 80, 225, 340);
    context.fillStyle = "#d94841";
    context.fillText(`Total keluar: ${rupiah(report.expense)}`, 440, 225, 340);
    context.fillStyle = "#354052";
    context.fillText(`Selisih: ${rupiah(report.net)}`, 800, 225, 350);
    context.fillStyle = "#20242f";
    context.font = "bold 21px Arial";
    context.fillText("RINCIAN BARANG / KEPERLUAN", 80, 285);
    tableHeaderY = 310;
    firstRowY = 360;
  }

  drawReportPdfTableHeader(context, tableHeaderY);
  if (!details.length && pageIndex === 0) {
    context.fillStyle = "#667085";
    context.font = "20px Arial";
    context.fillText("Belum ada rincian barang pada periode ini.", 90, firstRowY + 30);
  } else {
    details.forEach((detail, index) =>
      drawReportPdfDetail(context, detail, firstRowY + index * 48, index)
    );
  }

  context.fillStyle = "#8a93a3";
  context.font = "16px Arial";
  context.fillText(
    `Dicetak pada ${formatDate(new Date())} ${formatTime(new Date())}`,
    80,
    1680
  );
  context.fillText(`Halaman ${pageIndex + 1} dari ${pageCount}`, 1015, 1680);
  return canvas;
}

function renderReportPdfPages(report: ReportData, logo: HTMLImageElement): PdfPage[] {
  const firstPageCount = 25;
  const nextPageCount = 28;
  const pages: ReportDetailRow[][] = [];
  const details = report.details;
  pages.push(details.slice(0, firstPageCount));
  for (let offset = firstPageCount; offset < details.length; offset += nextPageCount) {
    pages.push(details.slice(offset, offset + nextPageCount));
  }
  return pages.map((pageDetails, index) => {
    const canvas = renderReportPdfCanvas(report, logo, pageDetails, index, pages.length);
    const base64 = canvas.toDataURL("image/jpeg", 0.94).split(",")[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let byteIndex = 0; byteIndex < binary.length; byteIndex += 1) {
      bytes[byteIndex] = binary.charCodeAt(byteIndex);
    }
    return { bytes, width: canvas.width, height: canvas.height };
  });
}

export function downloadReportPdf(
  report: ReportData | null,
  logo: HTMLImageElement | null,
  showToast: (msg: string) => void
) {
  if (!report) {
    showToast("Data laporan belum siap. Coba buka kembali menu Laporan.");
    return;
  }
  if (!logo || !logo.complete || !logo.naturalWidth) {
    showToast("Logo belum siap dimuat. Coba beberapa saat lagi.");
    return;
  }

  try {
    const pdfPages = renderReportPdfPages(report, logo);
    const pdf = createPdfBlob(pdfPages);
    const safePeriod = report.periodLabel
      .toLocaleLowerCase("id-ID")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const link = document.createElement("a");
    const pdfUrl = URL.createObjectURL(pdf);
    link.href = pdfUrl;
    link.download = `${report.title.toLocaleLowerCase("id-ID").replace(/\s+/g, "-")}-${safePeriod}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(pdfUrl), 30000);
    showToast("PDF laporan siap diunduh.");
  } catch (error) {
    console.error("Tidak dapat membuat PDF laporan.", error);
    showToast("PDF gagal dibuat. Periksa ruang penyimpanan dan coba lagi.");
  }
}

export interface ReceiptPdfInput {
  type: "Pemasukan" | "Pengeluaran";
  date: Date;
  items: Array<{
    name: string;
    unit: string;
    quantity: number;
    price: number;
    total: number;
  }>;
  total: number;
  cashValid: boolean;
  received: number;
  change: number;
  shortage: number;
}

function wrapReceiptText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

export function downloadReceiptPdf(
  receipt: ReceiptPdfInput,
  logo: HTMLImageElement | null,
  showToast: (msg: string) => void
) {
  if (!logo || !logo.complete || !logo.naturalWidth) {
    showToast("Logo belum siap dimuat. Coba beberapa saat lagi.");
    return;
  }

  try {
    // 58mm thermal roll width (~203 DPI => 440px wide canvas)
    const width = 440;
    const padX = 20;
    const innerW = width - padX * 2;
    const measureCanvas = document.createElement("canvas");
    const measureCtx = measureCanvas.getContext("2d");
    if (!measureCtx) throw new Error("Canvas tidak tersedia untuk membuat PDF.");

    measureCtx.font = "bold 20px 'Courier New', monospace";
    const wrappedItems = receipt.items.map((item) => ({
      ...item,
      nameLines: wrapReceiptText(measureCtx, item.name, innerW),
    }));

    const itemsHeight = wrappedItems.reduce(
      (sum, item) => sum + item.nameLines.length * 26 + 32,
      0
    );
    const cashBlockHeight =
      receipt.type === "Pemasukan" && receipt.cashValid ? 72 : 0;
    const headerHeight = 250;
    const footerHeight = 165 + cashBlockHeight;
    const totalHeight = headerHeight + itemsHeight + footerHeight;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = totalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas tidak tersedia untuk membuat PDF.");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const drawDashedLine = (lineY: number) => {
      ctx.save();
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(padX, lineY);
      ctx.lineTo(width - padX, lineY);
      ctx.stroke();
      ctx.restore();
    };

    // Store Logo & Header (centered)
    ctx.drawImage(logo, 270, 205, 485, 485, (width - 68) / 2, 18, 68, 68);
    ctx.fillStyle = "#111111";
    ctx.textAlign = "center";
    ctx.font = "bold 24px Arial, sans-serif";
    ctx.fillText("PD BANGKIT JAYA", width / 2, 114);
    ctx.font = "15px Arial, sans-serif";
    ctx.fillText("Blok Kedungkacip, Tanjungkerta", width / 2, 136);
    ctx.fillText("Kroya, Indramayu", width / 2, 156);

    drawDashedLine(174);

    ctx.textAlign = "left";
    ctx.font = "bold 17px 'Courier New', monospace";
    ctx.fillText(
      receipt.type === "Pengeluaran" ? "RINCIAN PENGELUARAN" : "NOTA BELANJAAN",
      padX,
      200
    );
    ctx.font = "15px 'Courier New', monospace";
    ctx.fillText(`${formatDate(receipt.date)} ${formatTime(receipt.date)}`, padX, 222);
    ctx.textAlign = "right";
    ctx.fillText(`${receipt.items.length} item`, width - padX, 222);
    ctx.textAlign = "left";

    drawDashedLine(238);

    // Itemized list (2-line POS format per item)
    let y = 264;
    wrappedItems.forEach((item) => {
      ctx.fillStyle = "#111111";
      ctx.font = "bold 18px 'Courier New', monospace";
      ctx.textAlign = "left";
      item.nameLines.forEach((line) => {
        ctx.fillText(line, padX, y);
        y += 24;
      });

      ctx.font = "17px 'Courier New', monospace";
      const qtyUnit = `${Number(item.quantity).toLocaleString("id-ID")} ${item.unit} x ${Number(
        item.price
      ).toLocaleString("id-ID")}`;
      ctx.fillText(qtyUnit, padX + 8, y);

      ctx.font = "bold 17px 'Courier New', monospace";
      ctx.textAlign = "right";
      ctx.fillText(rupiah(item.total), width - padX, y);
      ctx.textAlign = "left";
      y += 34;
    });

    drawDashedLine(y - 12);
    y += 16;

    // Totals
    ctx.fillStyle = "#111111";
    ctx.font = "bold 20px 'Courier New', monospace";
    ctx.textAlign = "left";
    ctx.fillText("TOTAL", padX, y);
    ctx.textAlign = "right";
    ctx.fillText(rupiah(receipt.total), width - padX, y);
    y += 30;

    if (receipt.type === "Pemasukan" && receipt.cashValid) {
      ctx.font = "18px 'Courier New', monospace";
      ctx.textAlign = "left";
      ctx.fillText("TUNAI", padX, y);
      ctx.textAlign = "right";
      ctx.fillText(rupiah(receipt.received), width - padX, y);
      y += 28;

      ctx.textAlign = "left";
      if (receipt.change > 0) {
        ctx.font = "bold 18px 'Courier New', monospace";
        ctx.fillText("KEMBALIAN", padX, y);
        ctx.textAlign = "right";
        ctx.fillText(rupiah(receipt.change), width - padX, y);
      } else if (receipt.shortage > 0) {
        ctx.font = "bold 18px 'Courier New', monospace";
        ctx.fillText("KURANG (BON)", padX, y);
        ctx.textAlign = "right";
        ctx.fillText(rupiah(receipt.shortage), width - padX, y);
      } else {
        ctx.fillText("STATUS", padX, y);
        ctx.textAlign = "right";
        ctx.fillText("UANG PAS", width - padX, y);
      }
      y += 28;
    }

    drawDashedLine(y - 6);
    y += 22;

    ctx.textAlign = "center";
    ctx.font = "15px 'Courier New', monospace";
    ctx.fillText("Terima kasih telah berbelanja", width / 2, y);
    ctx.fillText("di PD Bangkit Jaya", width / 2, y + 20);

    const base64 = canvas.toDataURL("image/jpeg", 0.95).split(",")[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }

    // Exact 58mm width in PDF points (58mm = 164.41pt) with continuous roll height
    const pageWidthPt = 164.41;
    const pageHeightPt = (canvas.height / canvas.width) * pageWidthPt;
    const pdf = createPdfBlob([
      {
        bytes,
        width: canvas.width,
        height: canvas.height,
        pageWidthPt,
        pageHeightPt,
      },
    ]);
    const link = document.createElement("a");
    const pdfUrl = URL.createObjectURL(pdf);
    link.href = pdfUrl;
    link.download = `nota-58mm-${receipt.date.toISOString().slice(0, 10)}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(pdfUrl), 30000);
    showToast("PDF nota 58mm siap diunduh.");
  } catch (error) {
    console.error("Tidak dapat membuat PDF nota belanjaan.", error);
    showToast("PDF gagal dibuat. Periksa ruang penyimpanan dan coba lagi.");
  }
}
