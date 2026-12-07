const storage = {
  read(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      console.error(`Tidak dapat membaca ${key} dari penyimpanan lokal.`, error);
      return fallback;
    }
  },
  writeState(nextProducts, nextTransactions, nextBonRecords = bonRecords) {
    try {
      localStorage.setItem("warungku-data", JSON.stringify({
        products: nextProducts,
        transactions: nextTransactions,
        bon: nextBonRecords
      }));
      return true;
    } catch (error) {
      console.error("Tidak dapat menyimpan data warung ke penyimpanan lokal.", error);
      showToast("Data gagal disimpan. Periksa ruang penyimpanan browser.");
      return false;
    }
  }
};

const savedState = storage.read("warungku-data", null);
const legacyProducts = storage.read("warungku-products", null);
const storedProducts = savedState && Array.isArray(savedState.products)
  ? savedState.products
  : legacyProducts;
const storedTransactions = savedState && Array.isArray(savedState.transactions)
  ? savedState.transactions
  : storage.read("warungku-transactions", []);
const storedBonRecords = savedState && Array.isArray(savedState.bon) ? savedState.bon : [];

function guessUnit(name) {
  const value = String(name || "").toLowerCase();
  if (value.includes("kg")) return "kg";
  if (value.includes("liter") || /\b1l\b/.test(value)) return "liter";
  if (value.includes("sachet")) return "sachet";
  if (value.includes("botol")) return "botol";
  if (value.includes("bungkus")) return "bungkus";
  return "pcs";
}

function compareProductNames(first, second) {
  return String(first.name || "").localeCompare(String(second.name || ""), "id", { sensitivity: "base" });
}

let products = (Array.isArray(storedProducts) ? storedProducts : [])
  .map(product => ({
    id: String(product.id || `p${Date.now()}${Math.random().toString(36).slice(2, 7)}`),
    name: String(product.name || "").trim(),
    unit: String(product.unit || guessUnit(product.name)),
    price: Number(product.price) || 0
  }))
  .sort(compareProductNames);
let transactions = (Array.isArray(storedTransactions) ? storedTransactions : []).map(transaction => {
  const items = (Array.isArray(transaction.items) ? transaction.items : []).map(item => {
    const product = products.find(entry => entry.id === (item.productId || item.id));
    const quantity = Number(item.quantity) || 0;
    const price = Number(item.price) || 0;
    return {
      productId: item.productId || item.id || null,
      name: item.name || (product ? product.name : "Barang"),
      unit: item.unit || (product ? product.unit : "pcs"),
      quantity,
      price,
      total: Number(item.total) || Math.round(quantity * price)
    };
  });
  const type = transaction.type === "Pengeluaran" ? "Pengeluaran" : "Pemasukan";
  return {
    ...transaction,
    type,
    expenseKind: transaction.expenseKind || (type === "Pengeluaran" ? "umum" : ""),
    payment: transaction.payment || "Tunai",
    items,
    total: Number(transaction.total) || items.reduce((sum, item) => sum + item.total, 0)
  };
});
let bonRecords = storedBonRecords
  .map(record => {
    const sourceTransaction = transactions.find(transaction => transaction.id === record.transactionId);
    const sourceItems = Array.isArray(record.items)
      ? record.items
      : sourceTransaction ? sourceTransaction.items : [];
    return {
      id: String(record.id || ""),
      name: String(record.name || "").trim(),
      amount: Number(record.amount) || 0,
      createdAt: record.createdAt || new Date().toISOString(),
      transactionId: String(record.transactionId || ""),
      items: sourceItems.map(item => ({
        name: String(item.name || "Barang"),
        unit: String(item.unit || "pcs"),
        quantity: Number(item.quantity) || 0,
        total: Number(item.total) || 0
      }))
    };
  })
  .filter(record => record.id && record.name && record.amount > 0);

let transactionType = "Pemasukan";
let currentExpenseKind = "stok";
let toastTimeout;
let pendingBonDetails = null;
let currentReportData = null;

const rupiah = value => new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0
}).format(Number(value) || 0);
const formatNumberWithDots = value => new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0
}).format(value);
const parseIntegerAmount = value => {
  const digits = String(value).replace(/\D/g, "");
  if (!digits) return null;
  const amount = Number(digits);
  return Number.isSafeInteger(amount) ? amount : null;
};

function formatIntegerInput(input) {
  const caretPosition = input.selectionStart;
  const digitsBeforeCaret = input.value
    .slice(0, caretPosition === null ? input.value.length : caretPosition)
    .replace(/\D/g, "").length;
  const digits = input.value.replace(/\D/g, "");
  const parsedAmount = digits ? Number(digits) : 0;
  const formatted = digits && Number.isSafeInteger(parsedAmount)
    ? formatNumberWithDots(parsedAmount)
    : digits;
  input.value = formatted;
  let nextCaretPosition = 0;
  let digitsPassed = 0;
  while (nextCaretPosition < formatted.length && digitsPassed < digitsBeforeCaret) {
    if (/\d/.test(formatted[nextCaretPosition])) digitsPassed += 1;
    nextCaretPosition += 1;
  }
  input.setSelectionRange(nextCaretPosition, nextCaretPosition);
}

const localDateKey = date => {
  const value = new Date(date);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
};
let todayKey = localDateKey(new Date());
const formatDate = date => new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric"
}).format(new Date(date));
const formatTime = date => new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit"
}).format(new Date(date));
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[char]));
const transactionValue = transaction => Number(transaction.total) || 0;
const transactionTypeOf = transaction => transaction.type === "Pengeluaran" ? "Pengeluaran" : "Pemasukan";

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove("show"), 2800);
}

function changePage(page) {
  const target = document.getElementById(`page-${page}`);
  if (!target) return;
  document.body.classList.toggle("dashboard-page", page === "dashboard");
  document.body.classList.toggle("catalog-page", page === "katalog");
  document.body.classList.toggle("transaction-page", page === "transaksi");
  document.querySelectorAll(".page-view").forEach(view => view.classList.toggle("active", view === target));
  document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item.dataset.page === page));
  const labels = {
    dashboard: "Dashboard",
    katalog: "Katalog",
    transaksi: "Transaksi",
    riwayat: "Riwayat",
    laporan: "Laporan"
  };
  document.getElementById("pageCrumb").textContent = labels[page];
  if (window.matchMedia("(max-width: 760px)").matches) {
    document.querySelector(".main-area").scrollTop = 0;
  } else {
    window.scrollTo(0, 0);
  }
  renderAll();
}

function lastDays(count) {
  const days = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    days.push({
      key: localDateKey(date),
      label: new Intl.DateTimeFormat("id-ID", { weekday: "short" }).format(date).replace(".", "")
    });
  }
  return days;
}

function amountForDay(dateKey, type) {
  return transactions
    .filter(transaction => localDateKey(transaction.date) === dateKey && transactionTypeOf(transaction) === type)
    .reduce((sum, transaction) => sum + transactionValue(transaction), 0);
}

function renderDashboard() {
  const currentDayKey = todayKey;
  const now = new Date();
  const monthKey = currentDayKey.slice(0, 7);
  const monthTransactions = transactions.filter(transaction => localDateKey(transaction.date).slice(0, 7) === monthKey);
  const monthIncomeTransactions = monthTransactions.filter(transaction => transactionTypeOf(transaction) === "Pemasukan");
  const monthExpenseTransactions = monthTransactions.filter(transaction =>
    transactionTypeOf(transaction) === "Pengeluaran" && transaction.expenseKind !== "bon"
  );
  const monthBonTransactions = monthTransactions.filter(transaction =>
    transactionTypeOf(transaction) === "Pengeluaran" && transaction.expenseKind === "bon"
  );
  const monthIncome = monthIncomeTransactions.reduce((sum, transaction) => sum + transactionValue(transaction), 0);
  const monthExpense = monthExpenseTransactions.reduce((sum, transaction) => sum + transactionValue(transaction), 0);
  const monthBonIssued = monthBonTransactions.reduce((sum, transaction) => sum + transactionValue(transaction), 0);
  const monthTotalExpense = monthExpense + monthBonIssued;
  const monthBon = bonRecords.reduce((sum, record) => sum + record.amount, 0);
  const todayIncome = amountForDay(currentDayKey, "Pemasukan");
  const monthLabel = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(now);
  const nextMonthLabel = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" })
    .format(new Date(now.getFullYear(), now.getMonth() + 1, 1));

  document.getElementById("balancePeriod").textContent = monthLabel;
  document.getElementById("statBalance").textContent = rupiah(monthIncome - monthTotalExpense);
  document.getElementById("statRevenueToday").textContent = rupiah(todayIncome);
  document.getElementById("statTotalIncome").textContent = rupiah(monthIncome);
  document.getElementById("statTotalExpense").textContent = rupiah(monthTotalExpense);

  const days = lastDays(7);
  const incomes = days.map(day => amountForDay(day.key, "Pemasukan"));
  const expenses = days.map(day => amountForDay(day.key, "Pengeluaran"));
  const max = Math.max(1, ...incomes, ...expenses);
  const weekNet = incomes.reduce((sum, value) => sum + value, 0) - expenses.reduce((sum, value) => sum + value, 0);
  document.getElementById("weekNet").textContent = rupiah(weekNet);
  document.getElementById("cashflowChart").innerHTML = days.map((day, index) =>
    `<div class="chart-column ${day.key === currentDayKey ? "today" : ""}">
      <div class="chart-bars">
        <span class="chart-bar income-bar" style="height:${Math.max(incomes[index] / max * 100, 2)}%" title="Masuk ${rupiah(incomes[index])}"></span>
        <span class="chart-bar expense-bar" style="height:${Math.max(expenses[index] / max * 100, 2)}%" title="Keluar ${rupiah(expenses[index])}"></span>
      </div>
      <span class="chart-day">${day.label}</span>
    </div>`
  ).join("");

  const monthTotal = monthIncome + monthExpense + monthBon;
  const incomeShare = monthTotal ? Math.round(monthIncome / monthTotal * 100) : 0;
  const expenseEndShare = monthTotal ? Math.round((monthIncome + monthExpense) / monthTotal * 100) : 0;
  const expenseShare = expenseEndShare - incomeShare;
  const bonShare = monthTotal ? 100 - expenseEndShare : 0;

  document.getElementById("monthlyPeriod").textContent = `1 ${monthLabel} 00.00 – 1 ${nextMonthLabel} 00.00`;
  document.getElementById("monthlyTotal").textContent = rupiah(monthTotal);
  document.getElementById("monthlyCount").textContent = `${monthTransactions.length} transaksi bulan ini`;
  document.getElementById("monthlyIncome").textContent = rupiah(monthIncome);
  document.getElementById("monthlyExpense").textContent = rupiah(monthExpense);
  document.getElementById("monthlyBon").textContent = rupiah(monthBon);
  document.getElementById("monthlyIncomeShare").textContent = `${incomeShare}% · ${monthIncomeTransactions.length} transaksi`;
  document.getElementById("monthlyExpenseShare").textContent = `${expenseShare}% · ${monthExpenseTransactions.length} transaksi`;
  document.getElementById("monthlyBonShare").textContent = `${bonShare}% · ${bonRecords.length} bon belum lunas`;
  document.getElementById("monthlyDeadline").textContent =
    `Pemasukan dan pengeluaran dihitung tanggal 1 pukul 00.00 hingga tanggal 1 ${nextMonthLabel} pukul 00.00. Bon menampilkan sisa yang belum lunas dari seluruh waktu.`;
  document.getElementById("monthlyPie").style.background = monthTotal
    ? `conic-gradient(#42b987 0 ${incomeShare}%, #ef9279 ${incomeShare}% ${expenseEndShare}%, #f5c542 ${expenseEndShare}% 100%)`
    : "conic-gradient(#dce5f4 0 100%)";
  document.getElementById("monthlyPie").setAttribute(
    "aria-label",
    `Grafik bulan ini: pemasukan ${rupiah(monthIncome)}, pengeluaran ${rupiah(monthExpense)}, bon ${rupiah(monthBon)}`
  );
  renderBonRecords();
}

function renderBonRecords() {
  const sortedRecords = [...bonRecords].sort((first, second) =>
    new Date(first.createdAt) - new Date(second.createdAt)
  );
  const totalOwed = sortedRecords.reduce((sum, record) => sum + record.amount, 0);
  document.getElementById("dashboardBonCount").textContent =
    `${sortedRecords.length} bon · ${rupiah(totalOwed)}`;
  document.getElementById("dashboardBonList").innerHTML = sortedRecords.length
    ? sortedRecords.map(record => `
      <article class="dashboard-bon-row">
        <div class="dashboard-bon-person">
          <strong>${escapeHTML(record.name)}</strong>
          <small>${formatDate(record.createdAt)}</small>
          <small class="dashboard-bon-products">${record.items.length
            ? record.items.map(item => `${escapeHTML(item.name)} · ${item.quantity.toLocaleString("id-ID")} ${escapeHTML(item.unit)} (${rupiah(item.total)})`).join(", ")
            : "Rincian barang tidak tersedia"}</small>
        </div>
        <strong class="dashboard-bon-amount">${rupiah(record.amount)}</strong>
        <div class="bon-payment-controls">
          <select data-bon-action="${escapeHTML(record.id)}" aria-label="Pilih pelunasan atau cicilan untuk ${escapeHTML(record.name)}">
            <option value="">Pilih pembayaran</option>
            <option value="full">Pelunasan</option>
            <option value="partial">Cicilan</option>
          </select>
          <div class="bon-installment-entry" hidden>
            <input type="text" inputmode="numeric" autocomplete="off" placeholder="Nominal cicilan (Rp)" data-bon-payment-amount="${escapeHTML(record.id)}" aria-label="Nominal cicilan untuk ${escapeHTML(record.name)}">
            <button type="button" class="bon-repayment-button" data-bon-save-payment="${escapeHTML(record.id)}">Simpan cicilan</button>
          </div>
        </div>
      </article>`).join("")
    : `<p class="empty-bon-list">Belum ada bon yang belum lunas.</p>`;
}

function transactionDescription(transaction) {
  const names = transaction.items.map(item => item.name).filter(Boolean);
  if (!names.length) return "Tanpa rincian";
  const visible = names.slice(0, 2).join(", ");
  return names.length > 2 ? `${visible}, +${names.length - 2} lainnya` : visible;
}

function transactionBonName(transaction) {
  const transactionId = String(transaction.id || "").replace(/-BON$/, "");
  const record = bonRecords.find(entry =>
    entry.id === transaction.bonId || entry.transactionId === transactionId
  );
  if (record) return record.name;
  const bonItem = transaction.items.find(item => item.name.startsWith("Bon pelanggan - "));
  return bonItem ? bonItem.name.slice("Bon pelanggan - ".length) : "";
}

function renderCatalog() {
  const query = document.getElementById("catalogSearch").value.trim().toLowerCase();
  const filtered = products.filter(product => product.name.toLowerCase().includes(query));
  document.getElementById("catalogRows").innerHTML = filtered.length
    ? filtered.map(product => `<tr>
        <td data-label="Nama barang"><div class="catalog-product-heading">
          <div class="product-name-cell"><strong>${escapeHTML(product.name)}</strong></div>
          <div class="catalog-row-actions">
            <button type="button" class="catalog-action edit" data-edit-product="${escapeHTML(product.id)}" aria-label="Edit ${escapeHTML(product.name)}">Edit</button>
            <button type="button" class="catalog-action delete" data-delete-product="${escapeHTML(product.id)}" aria-label="Hapus ${escapeHTML(product.name)}">Hapus</button>
          </div>
        </div></td>
        <td data-label="Satuan">${escapeHTML(product.unit)}</td>
        <td data-label="Harga satuan"><strong>${rupiah(product.price)}</strong></td>
      </tr>`).join("")
    : `<tr><td colspan="3" class="empty-table">${products.length ? "Barang tidak ditemukan." : "Katalog masih kosong. Tambahkan referensi barang untuk mempercepat input transaksi."}</td></tr>`;
}

function renderHistory() {
  const query = document.getElementById("historySearch").value.trim().toLowerCase();
  const filtered = [...transactions]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .filter(transaction =>
      transactionDescription(transaction).toLowerCase().includes(query) ||
      transactionTypeOf(transaction).toLowerCase().includes(query)
    );
  document.getElementById("historyCount").textContent = `${filtered.length} transaksi`;
  document.getElementById("historyRows").innerHTML = filtered.length
    ? filtered.map(transaction => {
      const description = transaction.expenseKind === "bon"
        ? `Bon (${transactionBonName(transaction)})`
        : transactionDescription(transaction);
      return `<tr>
        <td>${formatDate(transaction.date)} · ${formatTime(transaction.date)}</td>
        <td><span class="type-badge ${transactionTypeOf(transaction) === "Pemasukan" ? "income" : "expense"}">${transactionTypeOf(transaction)}</span></td>
        <td>${escapeHTML(description)}</td>
        <td><strong class="${transactionTypeOf(transaction) === "Pemasukan" ? "amount-in" : "amount-out"}">${rupiah(transactionValue(transaction))}</strong></td>
      </tr>`;
    }).join("")
    : `<tr><td colspan="4" class="empty-table">Belum ada transaksi yang cocok.</td></tr>`;
}

function renderReport() {
  const reportPeriod = document.getElementById("reportPeriod");
  const reportDate = document.getElementById("reportDate");
  const reportMonth = document.getElementById("reportMonth");
  const reportDateControl = document.getElementById("reportDateControl");
  const reportMonthControl = document.getElementById("reportMonthControl");
  const period = reportPeriod.value;

  if (!reportDate.value) reportDate.value = todayKey;
  const monthKeys = [...new Set(transactions.map(transaction => localDateKey(transaction.date).slice(0, 7)))]
    .sort((first, second) => second.localeCompare(first));
  const previousMonth = reportMonth.value;
  reportMonth.innerHTML = monthKeys.length
    ? monthKeys.map(monthKey => {
      const [year, month] = monthKey.split("-").map(Number);
      const label = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" })
        .format(new Date(year, month - 1, 1));
      return `<option value="${monthKey}">${escapeHTML(label)}</option>`;
    }).join("")
    : `<option value="">Belum ada bulan dalam riwayat</option>`;
  reportMonth.value = monthKeys.includes(previousMonth)
    ? previousMonth
    : monthKeys.includes(todayKey.slice(0, 7)) ? todayKey.slice(0, 7) : monthKeys[0] || "";
  reportMonth.disabled = monthKeys.length === 0;
  reportDateControl.hidden = period !== "daily";
  reportMonthControl.hidden = period !== "monthly";

  let periodLabel;
  let selectedTransactions;
  if (period === "monthly") {
    selectedTransactions = transactions.filter(transaction =>
      localDateKey(transaction.date).slice(0, 7) === reportMonth.value
    );
    if (reportMonth.value) {
      const [year, month] = reportMonth.value.split("-").map(Number);
      periodLabel = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" })
        .format(new Date(year, month - 1, 1));
    } else {
      periodLabel = "Belum ada bulan dalam riwayat";
    }
  } else {
    selectedTransactions = transactions.filter(transaction => localDateKey(transaction.date) === reportDate.value);
    periodLabel = new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(new Date(`${reportDate.value}T00:00:00`));
  }

  const incomeTransactions = selectedTransactions
    .filter(transaction => transactionTypeOf(transaction) === "Pemasukan");
  const expenseTransactions = selectedTransactions
    .filter(transaction => transactionTypeOf(transaction) === "Pengeluaran");
  const income = incomeTransactions
    .reduce((sum, transaction) => sum + transactionValue(transaction), 0);
  const expense = expenseTransactions
    .reduce((sum, transaction) => sum + transactionValue(transaction), 0);
  const reportDetails = [...selectedTransactions]
    .sort((first, second) => new Date(first.date) - new Date(second.date))
    .flatMap(transaction => transaction.items.map(item => ({
      date: transaction.date,
      type: transaction.expenseKind === "bon" ? "Bon" : transactionTypeOf(transaction),
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      price: item.price,
      total: item.total
    })));
  const reportTitle = period === "monthly" ? "Laporan Bulanan Toko" : "Laporan Harian Toko";
  currentReportData = {
    title: reportTitle,
    periodLabel,
    income,
    expense,
    net: income - expense,
    incomeCount: incomeTransactions.length,
    expenseCount: expenseTransactions.length,
    details: reportDetails
  };
  document.getElementById("reportPrintTitle").textContent = reportTitle;
  document.getElementById("reportPrintPeriod").textContent = periodLabel;
  document.getElementById("reportPeriodSummary").textContent = `${reportTitle} · ${periodLabel}`;
  document.getElementById("reportStats").innerHTML = `
    <p>Total masuk: <strong class="amount-in">${rupiah(income)}</strong></p>
    <p>Total keluar: <strong class="amount-out">${rupiah(expense)}</strong></p>
    <p>Selisih: <strong>${rupiah(income - expense)}</strong></p>`;
  document.getElementById("reportDetailsCount").textContent = `${reportDetails.length} rincian barang`;
  document.getElementById("reportDetailsRows").innerHTML = reportDetails.length
    ? reportDetails.map(detail => `<tr>
        <td>${formatDate(detail.date)} · ${formatTime(detail.date)}</td>
        <td><span class="type-badge ${detail.type === "Pemasukan" ? "income" : detail.type === "Bon" ? "bon" : "expense"}">${detail.type}</span></td>
        <td>${escapeHTML(detail.name)}</td>
        <td>${Number(detail.quantity).toLocaleString("id-ID")} ${escapeHTML(detail.unit)}</td>
        <td>${rupiah(detail.price)}</td>
        <td><strong>${rupiah(detail.total)}</strong></td>
      </tr>`).join("")
    : `<tr><td colspan="6" class="empty-table">Belum ada rincian barang pada periode ini.</td></tr>`;
}

function pdfTextBytes(text) {
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    bytes[index] = text.charCodeAt(index);
  }
  return bytes;
}

function createPdfBlob(pages) {
  const chunks = [];
  const offsets = [0];
  let byteLength = 0;
  const appendBytes = bytes => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const appendText = text => appendBytes(pdfTextBytes(text));
  const appendObject = (number, parts) => {
    offsets[number] = byteLength;
    appendText(`${number} 0 obj\n`);
    parts.forEach(part => typeof part === "string" ? appendText(part) : appendBytes(part));
    appendText("\nendobj\n");
  };

  appendText("%PDF-1.4\n");
  appendObject(1, ["<< /Type /Catalog /Pages 2 0 R >>"]);
  const pageObjectIds = pages.map((page, index) => 3 + index * 3);
  appendObject(2, [`<< /Type /Pages /Kids [${pageObjectIds.map(id => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`]);
  pages.forEach((page, index) => {
    const pageObjectId = pageObjectIds[index];
    const imageObjectId = pageObjectId + 1;
    const contentObjectId = pageObjectId + 2;
    appendObject(pageObjectId, [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] `,
      `/Resources << /XObject << /Im0 ${imageObjectId} 0 R >> >> /Contents ${contentObjectId} 0 R >>`
    ]);
    appendObject(imageObjectId, [
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} `,
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`,
      page.bytes,
      "\nendstream"
    ]);
    const pageContent = "q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ";
    appendObject(contentObjectId, [
      `<< /Length ${pageContent.length} >>\nstream\n${pageContent}\nendstream`
    ]);
  });

  const crossReferenceOffset = byteLength;
  const objectCount = 2 + pages.length * 3;
  appendText(`xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`);
  for (let number = 1; number <= objectCount; number += 1) {
    appendText(`${String(offsets[number]).padStart(10, "0")} 00000 n \n`);
  }
  appendText(`trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${crossReferenceOffset}\n%%EOF`);
  return new Blob(chunks, { type: "application/pdf" });
}

function drawReportPdfHeader(context, report, logo, continuation) {
  const logoSize = continuation ? 78 : 96;
  const logoY = continuation ? 38 : 45;
  const titleX = continuation ? 180 : 205;
  context.drawImage(logo, 270, 205, 485, 485, 80, logoY, logoSize, logoSize);
  context.fillStyle = "#1d4ed8";
  context.font = `bold ${continuation ? 28 : 30}px Arial`;
  context.fillText("PD BANGKIT JAYA", titleX, continuation ? 68 : 78);
  context.fillStyle = "#20242f";
  context.font = `bold ${continuation ? 23 : 25}px Arial`;
  context.fillText(continuation ? "Rincian Barang (Lanjutan)" : report.title, titleX, continuation ? 103 : 116);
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

function drawReportPdfTableHeader(context, y) {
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

function drawReportPdfDetail(context, detail, y, index) {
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
  context.fillText(`${Number(detail.quantity).toLocaleString("id-ID")} ${detail.unit}`, 730, y + 29, 115);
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

function renderReportPdfCanvas(report, logo, details, pageIndex, pageCount) {
  const canvas = document.createElement("canvas");
  canvas.width = 1240;
  canvas.height = 1754;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas tidak tersedia untuk membuat PDF.");

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const continuation = pageIndex > 0;
  drawReportPdfHeader(context, report, logo, continuation);
  let tableHeaderY;
  let firstRowY;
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
    details.forEach((detail, index) => drawReportPdfDetail(context, detail, firstRowY + index * 48, index));
  }

  context.fillStyle = "#8a93a3";
  context.font = "16px Arial";
  context.fillText(`Dicetak pada ${formatDate(new Date())} ${formatTime(new Date())}`, 80, 1680);
  context.fillText(`Halaman ${pageIndex + 1} dari ${pageCount}`, 1015, 1680);
  return canvas;
}

function renderReportPdfPages(report, logo) {
  const firstPageCount = 25;
  const nextPageCount = 28;
  const pages = [];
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

function downloadReportPdf() {
  if (!currentReportData) {
    showToast("Data laporan belum siap. Coba buka kembali menu Laporan.");
    return;
  }
  const logo = document.getElementById("reportPdfLogo");
  if (!logo.complete || !logo.naturalWidth) {
    showToast("Logo belum siap dimuat. Coba beberapa saat lagi.");
    return;
  }

  try {
    const pdfPages = renderReportPdfPages(currentReportData, logo);
    const pdf = createPdfBlob(pdfPages);
    const safePeriod = currentReportData.periodLabel
      .toLocaleLowerCase("id-ID")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const link = document.createElement("a");
    const pdfUrl = URL.createObjectURL(pdf);
    link.href = pdfUrl;
    link.download = `${currentReportData.title.toLocaleLowerCase("id-ID").replace(/\s+/g, "-")}-${safePeriod}.pdf`;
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

function currentLineRows() {
  return [...document.querySelectorAll(".transaction-line")];
}

function renderTransactionLines() {
  document.getElementById("transactionLines").innerHTML = "";
  addTransactionLine();
}

let transactionLineSequence = 0;

function addCustomUnitOption(select, unit) {
  const value = String(unit || "").trim();
  if (!value) return;
  const existing = [...select.options].find(option => option.value.toLocaleLowerCase("id-ID") === value.toLocaleLowerCase("id-ID"));
  if (existing) return existing.value;
  const customOption = select.querySelector('option[value="lainnya"]');
  const nextOption = [...select.options].find(option =>
    option.value !== "lainnya" &&
    option.textContent.localeCompare(value, "id-ID", { sensitivity: "base" }) > 0
  );
  const option = document.createElement("option");
  option.value = value;
  option.textContent = value;
  select.insertBefore(option, nextOption || customOption || null);
  return value;
}

function setUnitField(select, customInput, unit) {
  const value = String(unit || "").trim();
  const optionValue = addCustomUnitOption(select, value);
  if (optionValue) {
    select.value = optionValue;
    customInput.value = "";
    customInput.hidden = true;
    customInput.required = false;
    const customField = customInput.closest("#customProductUnitField");
    if (customField) customField.hidden = true;
  } else {
    select.value = "lainnya";
    customInput.hidden = false;
    customInput.required = true;
    customInput.value = value;
    const customField = customInput.closest("#customProductUnitField");
    if (customField) customField.hidden = false;
  }
}

function unitFieldValue(select, customInput) {
  return select.value === "lainnya" ? customInput.value.trim() : select.value.trim();
}

function updateCustomUnitVisibility(select) {
  const fieldLabel = select.closest("label");
  const form = select.closest("form");
  const customInput = fieldLabel.querySelector("[data-custom-unit]") ||
    (form ? form.querySelector('[name="customUnit"]') : null);
  if (!customInput) return;
  const isCustom = select.value === "lainnya";
  customInput.hidden = !isCustom;
  customInput.required = isCustom;
  const customField = customInput.closest("#customProductUnitField");
  if (customField) customField.hidden = !isCustom;
  if (isCustom) customInput.focus();
}

function addTransactionLine() {
  const line = document.createElement("div");
  line.className = "transaction-line";
  const defaultUnit = transactionType === "Pengeluaran" && document.getElementById("expenseKind").value === "umum"
    ? "kali"
    : "pcs";
  const nameInputId = `transaction-product-name-${++transactionLineSequence}`;
  const suggestionListId = `transaction-product-suggestions-${transactionLineSequence}`;
  line.dataset.defaultUnit = defaultUnit;
  line.innerHTML = `
    <div class="line-field line-name"><span>Nama barang / keperluan</span>
      <div class="line-name-control">
        <input id="${nameInputId}" data-field="name" type="text" maxlength="80" autocomplete="off" placeholder="Ketik nama barang..." aria-label="Nama barang atau keperluan" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${suggestionListId}" required>
        <div class="product-suggestions" id="${suggestionListId}" role="listbox" aria-label="Pilihan katalog" hidden></div>
      </div>
    </div>
    <label class="line-field"><span>Satuan</span>
      <select data-field="unit" required>
        <option value="botol">botol</option><option value="buah">buah</option><option value="bungkus">bungkus</option>
        <option value="cup">cup</option><option value="dus">dus</option><option value="gelas">gelas</option>
        <option value="gram">gram</option><option value="ikat">ikat</option><option value="kaleng">kaleng</option>
        <option value="kali">kali</option><option value="karung">karung</option><option value="kg">kg</option>
        <option value="lembar">lembar</option><option value="liter">liter</option><option value="meter">meter</option>
        <option value="ml">ml</option><option value="ons">ons</option><option value="pack">pack</option>
        <option value="pcs">pcs</option><option value="porsi">porsi</option><option value="sachet">sachet</option>
        <option value="lainnya">Lainnya…</option>
      </select>
      <input data-custom-unit type="text" maxlength="20" placeholder="Tulis satuan" aria-label="Satuan lainnya" hidden>
    </label>
    <label class="line-field"><span>Harga satuan</span><input data-field="price" type="number" min="1" step="1" inputmode="numeric" placeholder="0" required></label>
    <label class="line-field"><span>Jumlah</span><input data-field="quantity" type="number" min="0.01" step="any" inputmode="decimal" value="1" required></label>
    <div class="line-field line-total-field"><span>Total</span><strong class="line-total-value">${rupiah(0)}</strong></div>
    <button type="button" class="line-remove" data-remove-line aria-label="Hapus baris">×</button>`;
  line.querySelector('[data-field="unit"]').value = defaultUnit;
  document.getElementById("transactionLines").appendChild(line);
  updateTransactionTotals();
}

function findProductMatches(query) {
  const normalizedQuery = query.trim().toLocaleLowerCase("id-ID");
  if (!normalizedQuery) return [];
  return products
    .filter(product => product.name.toLocaleLowerCase("id-ID").includes(normalizedQuery))
    .sort((first, second) => {
      const firstStartsWith = first.name.toLocaleLowerCase("id-ID").startsWith(normalizedQuery);
      const secondStartsWith = second.name.toLocaleLowerCase("id-ID").startsWith(normalizedQuery);
      return Number(secondStartsWith) - Number(firstStartsWith) || compareProductNames(first, second);
    })
    .slice(0, 6);
}

function hideProductSuggestions(row) {
  const input = row.querySelector('[data-field="name"]');
  const list = row.querySelector(".product-suggestions");
  list.hidden = true;
  list.innerHTML = "";
  input.setAttribute("aria-expanded", "false");
  delete row.dataset.activeSuggestion;
}

function renderProductSuggestions(row) {
  const input = row.querySelector('[data-field="name"]');
  const list = row.querySelector(".product-suggestions");
  const matches = findProductMatches(input.value);
  if (!matches.length) {
    hideProductSuggestions(row);
    return;
  }
  delete row.dataset.activeSuggestion;
  list.innerHTML = matches.map(product => `
    <button type="button" class="product-suggestion" role="option" aria-selected="false" data-product-suggestion="${escapeHTML(product.id)}">
      <span class="product-suggestion-name">${escapeHTML(product.name)}</span>
      <span class="product-suggestion-details">${escapeHTML(product.unit)} · ${rupiah(product.price)}</span>
    </button>`).join("");
  list.hidden = false;
  input.setAttribute("aria-expanded", "true");
}

function selectCatalogProduct(row, productId) {
  const product = products.find(entry => entry.id === productId);
  if (!product) return;
  row.dataset.productId = product.id;
  row.querySelector('[data-field="name"]').value = product.name;
  setUnitField(row.querySelector('[data-field="unit"]'), row.querySelector("[data-custom-unit]"), product.unit);
  row.querySelector('[data-field="price"]').value = product.price;
  hideProductSuggestions(row);
  updateTransactionTotals();
}

function selectActiveProductSuggestion(row, direction) {
  const suggestions = [...row.querySelectorAll("[data-product-suggestion]")];
  if (!suggestions.length) return;
  const activeIndex = Number(row.dataset.activeSuggestion);
  const nextIndex = Number.isInteger(activeIndex)
    ? (activeIndex + direction + suggestions.length) % suggestions.length
    : direction > 0 ? 0 : suggestions.length - 1;
  suggestions.forEach((suggestion, index) => {
    suggestion.setAttribute("aria-selected", String(index === nextIndex));
  });
  row.dataset.activeSuggestion = String(nextIndex);
}

function hasTransactionDraft() {
  return cashReceivedInput.dataset.manual === "true" ||
    Boolean(pendingBonDetails) ||
    currentLineRows().some(row =>
    row.querySelector('[data-field="name"]').value.trim() !== "" ||
    row.querySelector('[data-field="price"]').value !== "" ||
    unitFieldValue(row.querySelector('[data-field="unit"]'), row.querySelector("[data-custom-unit]")) !== row.dataset.defaultUnit ||
    row.querySelector('[data-field="quantity"]').value !== "1"
  );
}

function confirmDiscardDraft() {
  return !hasTransactionDraft() || window.confirm("Rincian yang sudah diisi akan dihapus. Lanjutkan?");
}

function updateTransactionTotals() {
  let total = 0;
  currentLineRows().forEach(row => {
    const quantity = Number(row.querySelector('[data-field="quantity"]').value) || 0;
    const price = Number(row.querySelector('[data-field="price"]').value) || 0;
    const lineTotal = Math.round(quantity * price);
    row.querySelector(".line-total-value").textContent = rupiah(lineTotal);
    total += lineTotal;
  });
  document.getElementById("transactionTotal").textContent = rupiah(total);
  updateCashSettlement(total);
}

function getCashSettlement(total) {
  const isCashIncome = transactionType === "Pemasukan";
  if (!isCashIncome) return { received: total, change: 0, shortage: 0, valid: true };
  if (cashReceivedInput.value === "") return { received: 0, change: 0, shortage: 0, valid: false };
  const received = parseIntegerAmount(cashReceivedInput.value);
  if (received === null) {
    return { received: 0, change: 0, shortage: 0, valid: false };
  }
  return {
    received,
    change: Math.max(0, received - total),
    shortage: Math.max(0, total - received),
    valid: true
  };
}

function updateCashSettlement(total) {
  const isCashIncome = transactionType === "Pemasukan";
  cashPaymentFields.hidden = !isCashIncome;
  if (!isCashIncome) {
    pendingBonDetails = null;
    cashChangeInput.value = "0";
    return;
  }
  const settlement = getCashSettlement(total);
  cashChangeInput.value = formatNumberWithDots(settlement.valid ? settlement.change : 0);
  cashDifference.dataset.state = settlement.valid
    ? settlement.shortage > 0 ? "short" : settlement.change > 0 ? "change" : "exact"
    : "empty";
  if (!settlement.valid) {
    cashDifference.textContent = "Masukkan uang yang diterima.";
  } else if (settlement.shortage > 0) {
    cashDifference.textContent = `Kurang ${rupiah(settlement.shortage)}. Akan dicatat sebagai bon saat transaksi disimpan.`;
  } else if (settlement.change > 0) {
    cashDifference.textContent = "Kembalian terhitung otomatis.";
  } else {
    cashDifference.textContent = "Uang pas.";
  }
  if (settlement.shortage <= 0) {
    pendingBonDetails = null;
  }
}

function resetCashReceipt() {
  cashReceivedInput.value = "";
  cashChangeInput.value = "0";
  delete cashReceivedInput.dataset.manual;
  pendingBonDetails = null;
}

function readTransactionLines() {
  return currentLineRows().map(row => {
    const nameInput = row.querySelector('[data-field="name"]');
    const name = nameInput ? nameInput.value.trim() : "";
    const quantity = Number(row.querySelector('[data-field="quantity"]').value);
    const price = Number(row.querySelector('[data-field="price"]').value);
    const unit = unitFieldValue(row.querySelector('[data-field="unit"]'), row.querySelector("[data-custom-unit]"));
    return { productId: row.dataset.productId || null, name, unit, quantity, price, total: Math.round(quantity * price) };
  });
}

function saveTransaction() {
  const items = readTransactionLines();
  if (!items.length || items.some(item =>
    !item.name || !item.unit || !Number.isFinite(item.quantity) || item.quantity <= 0 ||
    !Number.isFinite(item.price) || item.price <= 0
  )) {
    showToast("Lengkapi nama barang, satuan, harga satuan, dan jumlah.");
    return;
  }

  const total = items.reduce((sum, item) => sum + item.total, 0);
  const payment = "Tunai";
  const settlement = getCashSettlement(total);
  if (transactionType === "Pemasukan" && !settlement.valid) {
    showToast("Masukkan jumlah uang tunai yang diterima.");
    cashReceivedInput.focus();
    return;
  }
  if (settlement.shortage > 0 && !pendingBonDetails) {
    openBonModal();
    return;
  }

  const expenseKind = transactionType === "Pengeluaran" ? document.getElementById("expenseKind").value : "";
  const nextProducts = [...products];
  const addedCatalogProducts = [];
  const shouldAddToCatalog = transactionType === "Pemasukan" ||
    (transactionType === "Pengeluaran" && expenseKind === "stok");
  items.forEach(item => {
    const normalizedName = item.name.toLocaleLowerCase("id-ID");
    const existingProduct = nextProducts.find(product =>
      product.name.toLocaleLowerCase("id-ID") === normalizedName
    );
    if (existingProduct) {
      item.productId = existingProduct.id;
      return;
    }
    if (!shouldAddToCatalog) return;
    const product = {
      id: `p${Date.now()}${Math.random().toString(36).slice(2, 7)}`,
      name: item.name,
      unit: item.unit,
      price: item.price
    };
    item.productId = product.id;
    nextProducts.push(product);
    addedCatalogProducts.push(product);
  });
  nextProducts.sort(compareProductNames);
  const date = new Date().toISOString();
  const bonCustomerName = pendingBonDetails ? pendingBonDetails.name : "";
  const transactionId = createTransactionId(date);
  const transaction = {
    id: transactionId,
    date,
    type: transactionType,
    expenseKind,
    payment,
    items,
    total,
    cashReceived: transactionType === "Pemasukan" ? settlement.received : total,
    change: transactionType === "Pemasukan" ? settlement.change : 0
  };
  const nextTransactions = [...transactions, transaction];
  const nextBonRecords = [...bonRecords];
  if (settlement.shortage > 0) {
    const bonId = `BON-${transactionId}`;
    const bonRecord = {
      id: bonId,
      name: pendingBonDetails.name,
      amount: settlement.shortage,
      createdAt: date,
      transactionId,
      items: items.map(item => ({ ...item }))
    };
    nextBonRecords.push(bonRecord);
    nextTransactions.push({
      id: `${transactionId}-BON`,
      date,
      type: "Pengeluaran",
      expenseKind: "bon",
      payment: "Bon pelanggan",
      items: [{
        productId: null,
        name: `Bon pelanggan - ${bonRecord.name}`,
        unit: "kali",
        quantity: 1,
        price: settlement.shortage,
        total: settlement.shortage
      }],
      total: settlement.shortage,
      bonId
    });
  }
  if (!storage.writeState(nextProducts, nextTransactions, nextBonRecords)) return;
  products = nextProducts;
  transactions = nextTransactions;
  bonRecords = nextBonRecords;
  renderAll();
  resetCashReceipt();
  renderTransactionLines();
  const successMessage = settlement.shortage > 0
    ? `Transaksi dicatat. Bon ${rupiah(settlement.shortage)} atas nama ${bonCustomerName}.`
    : `${transactionType} berhasil dicatat sebesar ${rupiah(transaction.total)}.`;
  showToast(addedCatalogProducts.length
    ? `${successMessage} ${addedCatalogProducts.length} barang baru otomatis masuk katalog.`
    : successMessage);
}

function createTransactionId(date) {
  const datePart = date.slice(2, 10).replace(/-/g, "");
  const uniquePart = `${Date.now()}${Math.random().toString(36).slice(2, 5)}`.slice(-7);
  return `TRX-${datePart}-${uniquePart}`;
}

function recordBonPayment(bonId, amount) {
  const bon = bonRecords.find(record => record.id === bonId);
  if (!bon) return;
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    showToast("Masukkan nominal cicilan yang valid.");
    return;
  }
  if (amount > bon.amount) {
    showToast(`Nominal tidak boleh melebihi sisa bon ${rupiah(bon.amount)}.`);
    return;
  }
  const remaining = bon.amount - amount;
  const isSettled = remaining === 0;
  const date = new Date().toISOString();
  const transaction = {
    id: createTransactionId(date),
    date,
    type: "Pemasukan",
    expenseKind: "",
    payment: isSettled ? "Tunai - pelunasan bon" : "Tunai - cicilan bon",
    kind: isSettled ? "pelunasan_bon" : "cicilan_bon",
    bonId: bon.id,
    items: [{
      productId: null,
      name: `${isSettled ? "Pelunasan" : "Cicilan"} bon - ${bon.name}`,
      unit: "kali",
      quantity: 1,
      price: amount,
      total: amount
    }],
    total: amount
  };
  const nextTransactions = [...transactions, transaction];
  const nextBonRecords = remaining
    ? bonRecords.map(record => record.id === bon.id ? { ...record, amount: remaining } : record)
    : bonRecords.filter(record => record.id !== bon.id);
  if (!storage.writeState(products, nextTransactions, nextBonRecords)) return;
  transactions = nextTransactions;
  bonRecords = nextBonRecords;
  renderAll();
  showToast(isSettled
    ? `Bon ${bon.name} lunas. Pemasukan ${rupiah(amount)} dicatat.`
    : `Cicilan ${rupiah(amount)} dicatat. Sisa bon ${bon.name}: ${rupiah(remaining)}.`);
}

function setTransactionType(type) {
  if (type === transactionType || !confirmDiscardDraft()) return;
  resetCashReceipt();
  transactionType = type;
  document.querySelectorAll(".type-choice").forEach(button => {
    const active = button.dataset.type === type;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const isExpense = type === "Pengeluaran";
  document.getElementById("expenseKindField").hidden = !isExpense;
  document.getElementById("lineHeading").textContent = isExpense ? "Rincian pengeluaran" : "Rincian pemasukan";
  document.getElementById("lineDescription").textContent = isExpense
    ? "Isi nama barang atau biaya, lalu lengkapi rincian."
    : "Isi barang yang dicatat atau pilih dari katalog.";
  document.getElementById("transactionHint").textContent =
    "Ketik nama barang untuk melihat pilihan katalog. Satuan dan harga terisi otomatis setelah dipilih.";
  renderTransactionLines();
}

function setExpenseKind() {
  const nextExpenseKind = document.getElementById("expenseKind").value;
  if (!confirmDiscardDraft()) {
    document.getElementById("expenseKind").value = currentExpenseKind;
    return;
  }
  currentExpenseKind = nextExpenseKind;
  document.getElementById("lineDescription").textContent = currentExpenseKind === "stok"
    ? "Isi nama barang yang dibeli, lalu lengkapi rincian."
    : "Masukkan nama biaya umum seperti listrik, ongkir, atau gaji.";
  document.getElementById("transactionHint").textContent =
    "Ketik nama untuk melihat pilihan katalog. Satuan dan harga terisi otomatis setelah dipilih.";
  renderTransactionLines();
}

function renderAll() {
  renderDashboard();
  renderCatalog();
  renderHistory();
  renderReport();
  updateTransactionTotals();
}

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => changePage(button.dataset.page));
});
document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => changePage(button.dataset.go));
});
document.querySelectorAll(".type-choice").forEach(button => {
  button.addEventListener("click", () => setTransactionType(button.dataset.type));
});
document.getElementById("expenseKind").addEventListener("change", setExpenseKind);
document.getElementById("addTransactionLine").addEventListener("click", addTransactionLine);
document.getElementById("saveTransaction").addEventListener("click", saveTransaction);
const transactionLines = document.getElementById("transactionLines");
const cashPaymentFields = document.getElementById("cashPaymentFields");
const cashReceivedInput = document.getElementById("cashReceived");
const cashChangeInput = document.getElementById("cashChange");
const cashDifference = document.getElementById("cashDifference");
const bonModal = document.getElementById("bonModal");
const bonForm = document.getElementById("bonForm");
const bonNameInput = bonForm.elements.namedItem("name");
const bonPurchaseItems = document.getElementById("bonPurchaseItems");
const dashboardBonList = document.getElementById("dashboardBonList");
cashReceivedInput.addEventListener("input", () => {
  cashReceivedInput.dataset.manual = "true";
  formatIntegerInput(cashReceivedInput);
  updateTransactionTotals();
});
dashboardBonList.addEventListener("change", event => {
  const select = event.target.closest("[data-bon-action]");
  if (!select) return;
  const bon = bonRecords.find(record => record.id === select.dataset.bonAction);
  if (!bon) return;
  if (select.value === "full") {
    recordBonPayment(bon.id, bon.amount);
    return;
  }
  const entry = select.closest(".bon-payment-controls").querySelector(".bon-installment-entry");
  entry.hidden = select.value !== "partial";
  if (select.value === "partial") {
    entry.querySelector("[data-bon-payment-amount]").focus();
  }
});
dashboardBonList.addEventListener("input", event => {
  const input = event.target.closest("[data-bon-payment-amount]");
  if (input) formatIntegerInput(input);
});
dashboardBonList.addEventListener("click", event => {
  const button = event.target.closest("[data-bon-save-payment]");
  if (!button) return;
  const input = button.closest(".bon-installment-entry").querySelector("[data-bon-payment-amount]");
  const amount = parseIntegerAmount(input.value);
  if (amount === null) {
    showToast("Masukkan nominal cicilan.");
    input.focus();
    return;
  }
  recordBonPayment(button.dataset.bonSavePayment, amount);
});
bonForm.addEventListener("submit", event => {
  event.preventDefault();
  const name = bonNameInput.value.trim();
  if (!name) {
    showToast("Masukkan nama pembeli untuk catatan bon.");
    bonNameInput.focus();
    return;
  }
  pendingBonDetails = { name };
  closeBonModal();
  saveTransaction();
});
document.getElementById("closeBonModal").addEventListener("click", closeBonModal);
document.getElementById("cancelBonModal").addEventListener("click", closeBonModal);
bonModal.addEventListener("click", event => {
  if (event.target === bonModal) closeBonModal();
});
transactionLines.addEventListener("input", event => {
  if (event.target.dataset.field === "name") {
    const row = event.target.closest(".transaction-line");
    const selectedProduct = products.find(product => product.id === row.dataset.productId);
    if (selectedProduct && selectedProduct.name.toLocaleLowerCase("id-ID") !== event.target.value.trim().toLocaleLowerCase("id-ID")) {
      delete row.dataset.productId;
    }
    const exactProduct = products.find(product =>
      product.name.toLocaleLowerCase("id-ID") === event.target.value.trim().toLocaleLowerCase("id-ID")
    );
    if (exactProduct) selectCatalogProduct(row, exactProduct.id);
    else renderProductSuggestions(row);
  }
  updateTransactionTotals();
});
transactionLines.addEventListener("change", event => {
  if (event.target.dataset.field === "unit") updateCustomUnitVisibility(event.target);
});
transactionLines.addEventListener("keydown", event => {
  const input = event.target.closest('[data-field="name"]');
  if (!input) return;
  const row = input.closest(".transaction-line");
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    if (!row.querySelector(".product-suggestions").hidden) {
      event.preventDefault();
      selectActiveProductSuggestion(row, event.key === "ArrowDown" ? 1 : -1);
    }
  } else if (event.key === "Enter" && !row.querySelector(".product-suggestions").hidden) {
    event.preventDefault();
    const selected = row.querySelector('[data-product-suggestion][aria-selected="true"]') ||
      row.querySelector("[data-product-suggestion]");
    if (selected) selectCatalogProduct(row, selected.dataset.productSuggestion);
  } else if (event.key === "Escape") {
    hideProductSuggestions(row);
  }
});
transactionLines.addEventListener("pointerdown", event => {
  if (event.target.closest("[data-product-suggestion]")) event.preventDefault();
});
transactionLines.addEventListener("click", event => {
  const suggestion = event.target.closest("[data-product-suggestion]");
  if (suggestion) {
    selectCatalogProduct(suggestion.closest(".transaction-line"), suggestion.dataset.productSuggestion);
    return;
  }
  const button = event.target.closest("[data-remove-line]");
  if (!button) return;
  button.closest(".transaction-line").remove();
  updateTransactionTotals();
});
transactionLines.addEventListener("focusout", event => {
  if (event.target.dataset.field !== "name") return;
  const row = event.target.closest(".transaction-line");
  window.setTimeout(() => {
    if (row.isConnected && !row.contains(document.activeElement)) hideProductSuggestions(row);
  }, 0);
});
document.getElementById("catalogSearch").addEventListener("input", renderCatalog);
document.getElementById("catalogRows").addEventListener("click", event => {
  const editButton = event.target.closest("[data-edit-product]");
  if (editButton) {
    const product = products.find(entry => entry.id === editButton.dataset.editProduct);
    if (product) openProductModal(product);
    return;
  }
  const deleteButton = event.target.closest("[data-delete-product]");
  if (!deleteButton) return;
  const product = products.find(entry => entry.id === deleteButton.dataset.deleteProduct);
  if (!product || !window.confirm(`Hapus "${product.name}" dari katalog? Riwayat transaksi tidak akan dihapus.`)) return;
  const nextProducts = products.filter(entry => entry.id !== product.id);
  if (!storage.writeState(nextProducts, transactions)) return;
  products = nextProducts;
  renderAll();
  renderTransactionLines();
  showToast(`${product.name} dihapus dari katalog.`);
});
document.getElementById("historySearch").addEventListener("input", renderHistory);
document.getElementById("printReport").addEventListener("click", downloadReportPdf);
document.getElementById("reportPeriod").addEventListener("change", renderReport);
document.getElementById("reportDate").addEventListener("change", renderReport);
document.getElementById("reportMonth").addEventListener("change", renderReport);

const productModal = document.getElementById("productModal");
const productForm = document.getElementById("productForm");
const voiceProductButton = document.getElementById("voiceProductButton");
const voiceProductLabel = document.getElementById("voiceProductLabel");
const productEntryStatus = document.getElementById("productEntryStatus");
const productScanPanel = document.getElementById("productScanPanel");
const productScanVideo = document.getElementById("productScanVideo");
const productScanStatus = document.getElementById("productScanStatus");
const productUnitSelect = productForm.elements.namedItem("unit");
const customProductUnitInput = productForm.elements.namedItem("customUnit");
const customProductUnitField = document.getElementById("customProductUnitField");
const productVoiceFields = [
  { name: "name", label: "nama barang" },
  { name: "unit", label: "satuan" },
  { name: "price", label: "harga satuan" }
];
let voiceRecognition = null;
let voiceActive = false;
let voiceListening = false;
let voiceFieldIndex = 0;
let voiceCompleted = false;
let voiceStartTimer = null;
let productScanStream = null;
let productScanDetector = null;
let productScanTimer = null;
let productScanActive = false;
let productScanRequested = false;
let editingProductId = null;

function openProductModal(product) {
  productForm.reset();
  editingProductId = product ? product.id : null;
  document.querySelector("#productModal .modal-heading h2").textContent = product ? "Edit produk" : "Tambah produk";
  productForm.querySelector('button[type="submit"]').textContent = product ? "Simpan perubahan" : "Simpan produk";
  customProductUnitField.hidden = true;
  customProductUnitInput.required = false;
  customProductUnitInput.value = "";
  if (product) {
    productForm.elements.namedItem("name").value = product.name;
    setUnitField(productUnitSelect, customProductUnitInput, product.unit);
    productForm.elements.namedItem("price").value = product.price;
  } else {
    productUnitSelect.value = "pcs";
  }
  productModal.classList.add("open");
  productModal.setAttribute("aria-hidden", "false");
  productForm.elements.namedItem("name").focus();
}

function refreshVoiceButton() {
  voiceProductLabel.textContent = voiceActive
    ? "Hentikan suara"
    : voiceFieldIndex > 0
      ? "Lanjutkan suara"
      : "Isi detail dengan suara";
  voiceProductButton.setAttribute("aria-pressed", String(voiceActive));
}

function normalizeSpokenUnit(transcript) {
  const value = transcript.toLowerCase().trim().replace(/\s+/g, " ");
  const aliases = {
    pcs: ["pcs", "piece", "pieces", "buah", "biji", "satuan", "unit"],
    kg: ["kg", "kilo", "kilogram", "kilo gram"],
    gram: ["gram", "g"],
    liter: ["liter", "litre"],
    botol: ["botol"],
    bungkus: ["bungkus", "paket"],
    sachet: ["sachet", "saset"],
    dus: ["dus", "dose"],
    karung: ["karung"]
  };
  const unit = Object.keys(aliases).find(key => aliases[key].some(alias => value === alias || value.includes(alias)));
  return unit || null;
}

function parseSpokenInteger(transcript) {
  const text = transcript.toLowerCase().replace(/\b(rupiah|rupiahnya|rp)\b/g, " ").trim();
  const numeric = text.match(/\d[\d.,]*/);
  if (numeric) {
    const number = Number(numeric[0].replace(/[.,]/g, ""));
    const multiplier = /\b(juta|jt)\b/.test(text) ? 1000000 : /\b(ribu|rb)\b/.test(text) ? 1000 : 1;
    return Number.isSafeInteger(number * multiplier) ? number * multiplier : null;
  }

  const words = text.replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const values = {
    nol: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5,
    enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11
  };
  let total = 0;
  let group = 0;
  let current = 0;
  let found = false;
  words.forEach(word => {
    if (Object.prototype.hasOwnProperty.call(values, word)) {
      current += values[word];
      found = true;
    } else if (word === "belas") {
      current = (current || 1) + 10;
      found = true;
    } else if (word === "puluh") {
      current = (current || 1) * 10;
      found = true;
    } else if (word === "ratus") {
      group += (current || 1) * 100;
      current = 0;
      found = true;
    } else if (word === "seratus") {
      group += 100;
      found = true;
    } else if (word === "ribu" || word === "seribu") {
      total += (group + current || 1) * 1000;
      group = 0;
      current = 0;
      found = true;
    } else if (word === "juta") {
      total += (group + current || 1) * 1000000;
      group = 0;
      current = 0;
      found = true;
    }
  });
  const result = total + group + current;
  return found && Number.isSafeInteger(result) ? result : null;
}

function parseVoiceProductField(field, transcript) {
  if (field.name === "name") {
    const name = transcript.trim();
    return name ? name.slice(0, 60) : null;
  }
  if (field.name === "unit") return normalizeSpokenUnit(transcript) || transcript.trim().slice(0, 20) || null;
  const number = parseSpokenInteger(transcript);
  if (number === null || !Number.isInteger(number)) return null;
  if (field.name === "price" && number <= 0) return null;
  return String(number);
}

function startVoiceRecognition() {
  if (!voiceActive || voiceFieldIndex >= productVoiceFields.length) return;
  productEntryStatus.textContent = `Sebutkan ${productVoiceFields[voiceFieldIndex].label}.`;
  try {
    voiceRecognition.start();
  } catch (error) {
    console.error("Tidak dapat memulai input suara.", error);
    voiceActive = false;
    voiceListening = false;
    productEntryStatus.textContent = "Input suara gagal dimulai. Coba lagi atau isi kolom secara manual.";
    refreshVoiceButton();
    showToast("Input suara gagal dimulai. Periksa izin mikrofon.");
  }
}

function toggleVoiceProductInput() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    productEntryStatus.textContent = "Browser ini belum mendukung input suara. Silakan isi kolom secara manual.";
    showToast("Input suara belum didukung browser ini.");
    return;
  }
  if (voiceActive) {
    voiceActive = false;
    if (voiceStartTimer) window.clearTimeout(voiceStartTimer);
    if (voiceRecognition && voiceListening) voiceRecognition.stop();
    productEntryStatus.textContent = voiceFieldIndex > 0
      ? "Input suara dijeda. Tekan Lanjutkan suara untuk meneruskan."
      : "Input suara dihentikan.";
    refreshVoiceButton();
    return;
  }
  if (voiceFieldIndex >= productVoiceFields.length) voiceFieldIndex = 0;
  if (!voiceRecognition) {
    voiceRecognition = new Recognition();
    voiceRecognition.lang = "id-ID";
    voiceRecognition.continuous = false;
    voiceRecognition.interimResults = false;
    voiceRecognition.onstart = () => {
      voiceListening = true;
      if (!voiceActive) voiceRecognition.stop();
    };
    voiceRecognition.onresult = event => {
      const result = event.results[event.resultIndex];
      if (!result || !result.isFinal || !result[0]) return;
      const field = productVoiceFields[voiceFieldIndex];
      const value = parseVoiceProductField(field, result[0].transcript);
      if (value === null) {
        voiceActive = false;
        const message = `Ucapan untuk ${field.label} belum terbaca. Coba lagi atau isi kolom secara manual.`;
        productEntryStatus.textContent = message;
        showToast(message);
        voiceRecognition.stop();
        refreshVoiceButton();
        return;
      }
      if (field.name === "unit") {
        setUnitField(productUnitSelect, customProductUnitInput, value);
      } else {
        productForm.elements.namedItem(field.name).value = value;
      }
      voiceFieldIndex += 1;
      if (voiceFieldIndex >= productVoiceFields.length) {
        voiceCompleted = true;
        voiceActive = false;
        productEntryStatus.textContent = "Nama, satuan, dan harga berhasil diisi.";
        voiceRecognition.stop();
        refreshVoiceButton();
        return;
      }
      productEntryStatus.textContent = `Terisi ${field.label}. Berikutnya, sebutkan ${productVoiceFields[voiceFieldIndex].label}.`;
    };
    voiceRecognition.onerror = event => {
      voiceActive = false;
      voiceListening = false;
      const messages = {
        "not-allowed": "Izin mikrofon ditolak. Aktifkan izin mikrofon untuk aplikasi atau browser.",
        "service-not-allowed": "Layanan input suara tidak diizinkan oleh browser.",
        "audio-capture": "Mikrofon tidak ditemukan atau tidak dapat digunakan.",
        network: "Input suara gagal karena layanan pengenal suara tidak tersedia.",
        "no-speech": "Suara tidak terdeteksi. Tekan tombol untuk mencoba lagi."
      };
      const message = messages[event.error] || "Input suara gagal. Coba lagi atau isi kolom secara manual.";
      productEntryStatus.textContent = message;
      if (event.error !== "aborted") showToast(message);
      refreshVoiceButton();
    };
    voiceRecognition.onend = () => {
      voiceListening = false;
      if (voiceCompleted) {
        voiceCompleted = false;
        voiceFieldIndex = 0;
        voiceActive = false;
        refreshVoiceButton();
        return;
      }
      if (!voiceActive) {
        refreshVoiceButton();
        return;
      }
      refreshVoiceButton();
      voiceStartTimer = window.setTimeout(startVoiceRecognition, 450);
    };
  }
  voiceActive = true;
  refreshVoiceButton();
  startVoiceRecognition();
}

function stopVoiceProductInput() {
  voiceActive = false;
  if (voiceStartTimer) window.clearTimeout(voiceStartTimer);
  voiceStartTimer = null;
  if (voiceRecognition && voiceListening) voiceRecognition.stop();
  voiceListening = false;
  voiceFieldIndex = 0;
  voiceCompleted = false;
  refreshVoiceButton();
}

function stopProductScan() {
  productScanRequested = false;
  productScanActive = false;
  if (productScanTimer) window.clearTimeout(productScanTimer);
  productScanTimer = null;
  if (productScanStream) {
    productScanStream.getTracks().forEach(track => track.stop());
    productScanStream = null;
  }
  productScanDetector = null;
  productScanVideo.srcObject = null;
  productScanPanel.hidden = true;
}

function productNameFromCode(value) {
  const rawValue = String(value || "").trim();
  if (!rawValue) return "";
  try {
    const parsed = JSON.parse(rawValue);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const name = parsed.name || parsed.productName || parsed.product_name;
      if (typeof name === "string" && name.trim()) return name.trim().slice(0, 60);
    }
  } catch (error) {
    // Product QR codes may contain plain text rather than JSON.
  }
  return rawValue.slice(0, 60);
}

function scanProductFrame() {
  if (!productScanActive || !productScanDetector) return;
  productScanDetector.detect(productScanVideo).then(codes => {
    if (!productScanActive) return;
    const value = codes.length ? productNameFromCode(codes[0].rawValue) : "";
    if (value) {
      productForm.elements.namedItem("name").value = value;
      stopProductScan();
      productEntryStatus.textContent = "Nama barang berhasil diisi dari QR/barcode.";
      showToast("Nama barang berhasil diisi dari QR/barcode.");
      return;
    }
    productScanTimer = window.setTimeout(scanProductFrame, 160);
  }).catch(error => {
    console.error("Pemindaian kode produk gagal.", error);
    stopProductScan();
    const message = "Pemindaian gagal. Periksa izin kamera lalu coba lagi.";
    productEntryStatus.textContent = message;
    showToast(message);
  });
}

async function startProductScan() {
  if (productScanRequested || productScanActive) {
    stopProductScan();
    productEntryStatus.textContent = "Pemindaian dihentikan.";
    return;
  }
  if (!window.BarcodeDetector) {
    const message = "Pemindai QR/barcode belum didukung browser ini.";
    productEntryStatus.textContent = message;
    showToast(message);
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    const message = "Kamera tidak tersedia. Buka aplikasi melalui browser yang mendukung akses kamera.";
    productEntryStatus.textContent = message;
    showToast(message);
    return;
  }
  productScanRequested = true;
  productScanPanel.hidden = false;
  productScanStatus.textContent = "Meminta izin kamera...";
  try {
    const supportedFormats = typeof window.BarcodeDetector.getSupportedFormats === "function"
      ? await window.BarcodeDetector.getSupportedFormats()
      : ["qr_code", "ean_13", "ean_8", "upc_a", "upc_e", "code_128"];
    if (!productScanRequested) return;
    const formats = ["qr_code", "ean_13", "ean_8", "upc_a", "upc_e", "code_128"]
      .filter(format => supportedFormats.includes(format));
    if (!formats.length) {
      throw new Error("Perangkat ini tidak menyediakan format QR/barcode yang didukung.");
    }
    productScanDetector = new window.BarcodeDetector({ formats });
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false
    });
    if (!productScanRequested) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    productScanStream = stream;
    productScanVideo.srcObject = productScanStream;
    await productScanVideo.play();
    if (!productScanRequested) return;
    productScanActive = true;
    productScanStatus.textContent = "Arahkan kamera ke QR/barcode produk.";
    scanProductFrame();
  } catch (error) {
    console.error("Tidak dapat memulai pemindai kode produk.", error);
    if (!productScanRequested) return;
    stopProductScan();
    const message = error.name === "NotAllowedError" || error.name === "SecurityError"
      ? "Izin kamera ditolak. Aktifkan izin kamera untuk aplikasi atau browser."
      : error.name === "NotFoundError"
        ? "Kamera tidak ditemukan pada perangkat ini."
        : error.message || "Kamera tidak dapat dibuka. Periksa izin kamera lalu coba lagi.";
    productEntryStatus.textContent = message;
    showToast(message);
  }
}

function closeModal() {
  stopVoiceProductInput();
  stopProductScan();
  editingProductId = null;
  document.querySelector("#productModal .modal-heading h2").textContent = "Tambah produk";
  productForm.querySelector('button[type="submit"]').textContent = "Simpan produk";
  productModal.classList.remove("open");
  productModal.setAttribute("aria-hidden", "true");
}
document.getElementById("addProductButton").addEventListener("click", () => openProductModal(null));
productUnitSelect.addEventListener("change", () => updateCustomUnitVisibility(productUnitSelect));
document.getElementById("closeProductModal").addEventListener("click", closeModal);
document.getElementById("cancelProduct").addEventListener("click", closeModal);
voiceProductButton.addEventListener("click", toggleVoiceProductInput);
document.getElementById("scanProductButton").addEventListener("click", startProductScan);
document.getElementById("stopProductScan").addEventListener("click", () => {
  stopProductScan();
  productEntryStatus.textContent = "Pemindaian dihentikan.";
});
productModal.addEventListener("click", event => {
  if (event.target === productModal) closeModal();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeModal();
    closeBonModal();
  }
});
productForm.addEventListener("submit", event => {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const name = String(formData.get("name")).trim();
  const unit = unitFieldValue(productUnitSelect, customProductUnitInput);
  const price = Number(formData.get("price"));
  if (!name || !unit || !Number.isFinite(price) || price <= 0) {
    showToast("Periksa kembali nama, satuan, dan harga barang.");
    return;
  }
  const wasEditing = Boolean(editingProductId);
  const nextProducts = editingProductId
    ? products.map(product => product.id === editingProductId
      ? { ...product, name, unit, price }
      : product
    ).sort(compareProductNames)
    : [...products, {
      id: `p${Date.now()}`,
      name,
      unit,
      price
    }].sort(compareProductNames);
  if (!storage.writeState(nextProducts, transactions)) return;
  products = nextProducts;
  event.currentTarget.reset();
  closeModal();
  renderAll();
  renderTransactionLines();
  showToast(wasEditing ? `${name} berhasil diperbarui.` : `${name} berhasil ditambahkan ke katalog.`);
});

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric"
});

function updateDateLabels() {
  const formattedDate = dateFormatter.format(new Date());
  document.getElementById("todayLabel").textContent = formattedDate;
  document.querySelectorAll("[data-header-date]").forEach(label => {
    label.textContent = formattedDate;
  });
}

function refreshDateDependentViews() {
  const previousTodayKey = todayKey;
  todayKey = localDateKey(new Date());
  const reportDate = document.getElementById("reportDate");
  if (document.getElementById("reportPeriod").value === "daily" && reportDate.value === previousTodayKey) {
    reportDate.value = todayKey;
  }
  updateDateLabels();
  renderDashboard();
  renderReport();
}

function scheduleCalendarRefresh() {
  const now = new Date();
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  setTimeout(() => {
    refreshDateDependentViews();
    scheduleCalendarRefresh();
  }, nextMidnight.getTime() - now.getTime());
}

function openBonModal() {
  bonNameInput.value = pendingBonDetails ? pendingBonDetails.name : "";
  bonPurchaseItems.innerHTML = readTransactionLines().map(item => `
    <li>
      <span>${escapeHTML(item.name)}<small>${item.quantity.toLocaleString("id-ID")} ${escapeHTML(item.unit)}</small></span>
      <strong>${rupiah(item.total)}</strong>
    </li>`).join("");
  bonModal.classList.add("open");
  bonModal.setAttribute("aria-hidden", "false");
  bonNameInput.focus();
}

function closeBonModal() {
  bonModal.classList.remove("open");
  bonModal.setAttribute("aria-hidden", "true");
}

updateDateLabels();
renderTransactionLines();
renderAll();
scheduleCalendarRefresh();
