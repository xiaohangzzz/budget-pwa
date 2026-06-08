const STORAGE_KEY = "simple-budget-pwa-records-v1";

const categories = {
  expense: ["餐饮", "交通", "购物", "住房", "娱乐", "医疗", "学习", "其他"],
  income: ["工资", "奖金", "兼职", "投资", "礼金", "其他"],
};

const state = {
  records: loadRecords(),
  currentMonth: toMonthValue(new Date()),
  deferredInstallPrompt: null,
};

const els = {
  installButton: document.querySelector("#installButton"),
  monthPicker: document.querySelector("#monthPicker"),
  prevMonth: document.querySelector("#prevMonth"),
  nextMonth: document.querySelector("#nextMonth"),
  netAmount: document.querySelector("#netAmount"),
  incomeAmount: document.querySelector("#incomeAmount"),
  expenseAmount: document.querySelector("#expenseAmount"),
  form: document.querySelector("#entryForm"),
  amountInput: document.querySelector("#amountInput"),
  categoryInput: document.querySelector("#categoryInput"),
  dateInput: document.querySelector("#dateInput"),
  noteInput: document.querySelector("#noteInput"),
  recordsList: document.querySelector("#recordsList"),
  emptyState: document.querySelector("#emptyState"),
  exportButton: document.querySelector("#exportButton"),
};

function loadRecords() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveRecords() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.records));
}

function toMonthValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function toDateValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function money(value) {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    minimumFractionDigits: 2,
  }).format(value);
}

function setMonth(monthValue) {
  state.currentMonth = monthValue;
  els.monthPicker.value = monthValue;
  render();
}

function shiftMonth(offset) {
  const [year, month] = state.currentMonth.split("-").map(Number);
  const next = new Date(year, month - 1 + offset, 1);
  setMonth(toMonthValue(next));
}

function currentType() {
  return new FormData(els.form).get("type");
}

function renderCategories() {
  const type = currentType();
  els.categoryInput.innerHTML = "";
  categories[type].forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    els.categoryInput.append(option);
  });
}

function monthRecords() {
  return state.records
    .filter((record) => record.date.startsWith(state.currentMonth))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

function render() {
  const records = monthRecords();
  const income = records
    .filter((record) => record.type === "income")
    .reduce((sum, record) => sum + record.amount, 0);
  const expense = records
    .filter((record) => record.type === "expense")
    .reduce((sum, record) => sum + record.amount, 0);

  els.incomeAmount.textContent = money(income);
  els.expenseAmount.textContent = money(expense);
  els.netAmount.textContent = money(income - expense);

  els.recordsList.innerHTML = "";
  els.emptyState.hidden = records.length > 0;

  records.forEach((record) => {
    const item = document.createElement("article");
    item.className = "record";

    const title = document.createElement("div");
    title.className = "record-title";

    const category = document.createElement("strong");
    category.textContent = record.category;

    const detail = document.createElement("span");
    detail.textContent = [record.date, record.note].filter(Boolean).join(" · ");

    title.append(category, detail);

    const amount = document.createElement("div");
    amount.className = `record-amount ${record.type}`;
    amount.textContent = `${record.type === "income" ? "+" : "-"}${money(record.amount)}`;

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-button";
    deleteButton.type = "button";
    deleteButton.setAttribute("aria-label", "删除记录");
    deleteButton.textContent = "×";
    deleteButton.addEventListener("click", () => deleteRecord(record.id));

    item.append(title, amount, deleteButton);
    els.recordsList.append(item);
  });
}

function addRecord(event) {
  event.preventDefault();
  const amount = Number(els.amountInput.value);
  if (!Number.isFinite(amount) || amount <= 0) {
    els.amountInput.focus();
    return;
  }

  state.records.push({
    id: window.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    type: currentType(),
    amount: Math.round(amount * 100) / 100,
    category: els.categoryInput.value,
    date: els.dateInput.value,
    note: els.noteInput.value.trim(),
    createdAt: Date.now(),
  });

  saveRecords();
  els.amountInput.value = "";
  els.noteInput.value = "";
  setMonth(els.dateInput.value.slice(0, 7));
}

function deleteRecord(id) {
  if (!confirm("确定删除这条记录吗？")) {
    return;
  }
  state.records = state.records.filter((record) => record.id !== id);
  saveRecords();
  render();
}

function exportCsv() {
  const rows = [["类型", "金额", "分类", "日期", "备注"]];
  monthRecords().forEach((record) => {
    rows.push([
      record.type === "income" ? "收入" : "支出",
      record.amount,
      record.category,
      record.date,
      record.note || "",
    ]);
  });

  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `轻账本-${state.currentMonth}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function setupPwa() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("service-worker.js");
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state.deferredInstallPrompt = event;
    els.installButton.hidden = false;
  });

  els.installButton.addEventListener("click", async () => {
    if (!state.deferredInstallPrompt) {
      return;
    }
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    els.installButton.hidden = true;
  });
}

function init() {
  els.monthPicker.value = state.currentMonth;
  els.dateInput.value = toDateValue(new Date());
  renderCategories();
  render();
  setupPwa();

  els.form.addEventListener("submit", addRecord);
  els.monthPicker.addEventListener("change", () => setMonth(els.monthPicker.value));
  els.prevMonth.addEventListener("click", () => shiftMonth(-1));
  els.nextMonth.addEventListener("click", () => shiftMonth(1));
  els.exportButton.addEventListener("click", exportCsv);
  els.form.querySelectorAll('input[name="type"]').forEach((input) => {
    input.addEventListener("change", renderCategories);
  });
}

init();
