const STORAGE_KEY = 'school_correspondence_records_v1';
const SETTINGS_KEY = 'school_correspondence_settings_v1';

let records = [];
let schoolSettings = {
  adminDept: 'الإدارة العامة للتعليم',
  schoolName: 'المدرسة',
  academicYear: '1447 هـ',
  staffName: '',
  principalName: ''
};

document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  loadRecords();
  setDefaultDate();
  suggestNextNumber();
  renderAll();
});

function setDefaultDate() {
  const dateInput = document.getElementById('recordDate');
  if (!dateInput.value) {
    const today = new Date().toISOString().split('T')[0];
    dateInput.value = today;
  }
}

function loadSettings() {
  try {
    const saved = localStorage.getItem(SETTINGS_KEY);
    if (saved) {
      schoolSettings = { ...schoolSettings, ...JSON.parse(saved) };
    }
  } catch (e) {
    console.error('Error loading settings:', e);
  }
  applySettingsToUI();
}

function applySettingsToUI() {
  const sName = schoolSettings.schoolName || 'نظام إدارة الصادر والوارد المدرسي';
  const aDept = schoolSettings.adminDept || 'الإدارة العامة للتعليم';
  const year = schoolSettings.academicYear || '1447 هـ';
  const staff = schoolSettings.staffName || '..............................';
  const principal = schoolSettings.principalName || '..............................';

  document.getElementById('headerSchoolName').textContent =
    schoolSettings.schoolName && schoolSettings.schoolName !== 'المدرسة'
      ? `نظام الصادر والوارد — ${schoolSettings.schoolName}`
      : 'نظام إدارة الصادر والوارد المدرسي';

  document.getElementById('headerAdminName').textContent =
    schoolSettings.staffName
      ? `الموظف الإداري: ${schoolSettings.staffName} | ${aDept}`
      : `${aDept} — أرشفة ومتابعة المعاملات`;

  // تحديث ترويسة وتذييل الطباعة
  document.getElementById('printAdminDept').textContent = aDept;
  document.getElementById('printSchoolName').textContent = `المدرسة: ${sName}`;
  document.getElementById('printAcademicYear').textContent = year;
  document.getElementById('printStaffSign').textContent = `الاسم: ${staff}`;
  document.getElementById('printPrincipalSign').textContent = `الاسم: ${principal}`;

  document.getElementById('statsPrintAdminDept').textContent = aDept;
  document.getElementById('statsPrintSchoolName').textContent = `المدرسة: ${sName}`;
  document.getElementById('statsPrintAcademicYear').textContent = year;
  document.getElementById('statsStaffSign').textContent = `الاسم: ${staff}`;
  document.getElementById('statsPrincipalSign').textContent = `الاسم: ${principal}`;
}

function openSettingsModal() {
  document.getElementById('setAdminDept').value = schoolSettings.adminDept || '';
  document.getElementById('setSchoolName').value = schoolSettings.schoolName || '';
  document.getElementById('setAcademicYear').value = schoolSettings.academicYear || '';
  document.getElementById('setStaffName').value = schoolSettings.staffName || '';
  document.getElementById('setPrincipalName').value = schoolSettings.principalName || '';
  document.getElementById('settingsModal').classList.remove('hidden');
}

function closeSettingsModal() {
  document.getElementById('settingsModal').classList.add('hidden');
}

function saveSchoolSettings(event) {
  event.preventDefault();
  schoolSettings = {
    adminDept: document.getElementById('setAdminDept').value.trim() || 'الإدارة العامة للتعليم',
    schoolName: document.getElementById('setSchoolName').value.trim() || 'المدرسة',
    academicYear: document.getElementById('setAcademicYear').value.trim() || '1447 هـ',
    staffName: document.getElementById('setStaffName').value.trim(),
    principalName: document.getElementById('setPrincipalName').value.trim()
  };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(schoolSettings));
  applySettingsToUI();
  closeSettingsModal();
  showToast('تم حفظ بيانات المدرسة بنجاح');
}

function loadRecords() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    records = saved ? JSON.parse(saved) : [];
  } catch (e) {
    console.error('Error loading records:', e);
    records = [];
  }
}

function saveRecords() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function suggestNextNumber() {
  const editId = document.getElementById('recordId').value;
  if (editId) return;

  const type = document.getElementById('recordType').value;
  const sameType = records.filter(r => r.type === type);
  let maxNum = 0;
  sameType.forEach(r => {
    const num = parseInt(String(r.number).replace(/\D/g, ''), 10);
    if (!isNaN(num) && num > maxNum) maxNum = num;
  });
  document.getElementById('recordNumber').value = maxNum + 1;
}

function handleFormSubmit(event) {
  event.preventDefault();

  const id = document.getElementById('recordId').value;
  const recordData = {
    id: id || Date.now().toString(),
    type: document.getElementById('recordType').value,
    number: document.getElementById('recordNumber').value.trim(),
    date: document.getElementById('recordDate').value,
    hijri: document.getElementById('recordHijri').value.trim(),
    subject: document.getElementById('recordSubject').value.trim(),
    entity: document.getElementById('recordEntity').value.trim(),
    status: document.getElementById('recordStatus').value,
    staff: document.getElementById('recordStaff').value.trim() || schoolSettings.staffName || '',
    attachments: document.getElementById('recordAttachments').value.trim() || 'بدون',
    link: document.getElementById('recordLink').value.trim(),
    notes: document.getElementById('recordNotes').value.trim(),
    updatedAt: new Date().toISOString()
  };

  if (id) {
    const index = records.findIndex(r => r.id === id);
    if (index !== -1) {
      records[index] = recordData;
      showToast('تم تحديث بيانات المعاملة بنجاح');
    }
  } else {
    records.unshift(recordData);
    showToast('تم حفظ المعاملة في السجل بنجاح');
  }

  saveRecords();
  resetForm();
  renderAll();
}

function editRecord(id) {
  const rec = records.find(r => r.id === id);
  if (!rec) return;

  document.getElementById('recordId').value = rec.id;
  document.getElementById('recordType').value = rec.type;
  document.getElementById('recordNumber').value = rec.number;
  document.getElementById('recordDate').value = rec.date;
  document.getElementById('recordHijri').value = rec.hijri || '';
  document.getElementById('recordSubject').value = rec.subject;
  document.getElementById('recordEntity').value = rec.entity;
  document.getElementById('recordStatus').value = rec.status;
  document.getElementById('recordStaff').value = rec.staff || '';
  document.getElementById('recordAttachments').value = rec.attachments || '';
  document.getElementById('recordLink').value = rec.link || '';
  document.getElementById('recordNotes').value = rec.notes || '';

  document.getElementById('formTitle').textContent = `✏️ تعديل معاملة رقم (${rec.number})`;
  document.getElementById('submitBtn').textContent = '💾 حفظ التعديلات';
  document.getElementById('cancelEditBtn').classList.remove('hidden');

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteRecord(id) {
  if (!confirm('هل أنت متأكد من حذف هذه المعاملة نهائياً؟')) return;
  records = records.filter(r => r.id !== id);
  saveRecords();
  renderAll();
  showToast('تم حذف المعاملة');
}

function resetForm() {
  document.getElementById('recordForm').reset();
  document.getElementById('recordId').value = '';
  document.getElementById('formTitle').textContent = '➕ تسجيل معاملة جديدة';
  document.getElementById('submitBtn').textContent = '💾 حفظ المعاملة';
  document.getElementById('cancelEditBtn').classList.add('hidden');
  setDefaultDate();
  suggestNextNumber();
}

function getFilteredRecords() {
  const query = document.getElementById('searchInput').value.trim().toLowerCase();
  const typeFilter = document.getElementById('filterType').value;
  const statusFilter = document.getElementById('filterStatus').value;
  const dateFrom = document.getElementById('filterDateFrom').value;
  const dateTo = document.getElementById('filterDateTo').value;

  return records.filter(r => {
    if (typeFilter !== 'الكل' && r.type !== typeFilter) return false;
    if (statusFilter !== 'الكل' && r.status !== statusFilter) return false;
    if (dateFrom && r.date < dateFrom) return false;
    if (dateTo && r.date > dateTo) return false;

    if (query) {
      const searchable = [
        r.number,
        r.type,
        r.subject,
        r.entity,
        r.status,
        r.staff,
        r.hijri,
        r.notes
      ].join(' ').toLowerCase();
      if (!searchable.includes(query)) return false;
    }
    return true;
  });
}

function resetFilters() {
  document.getElementById('searchInput').value = '';
  document.getElementById('filterType').value = 'الكل';
  document.getElementById('filterStatus').value = 'الكل';
  document.getElementById('filterDateFrom').value = '';
  document.getElementById('filterDateTo').value = '';
  renderRecords();
}

function getStatusBadgeClass(status) {
  switch (status) {
    case 'منجزة': return 'badge-done';
    case 'تحت الإجراء': return 'badge-progress';
    case 'بانتظار الرد': return 'badge-wait';
    case 'عاجل': return 'badge-urgent';
    default: return 'badge-done';
  }
}

function escapeHTML(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderRecords() {
  const filtered = getFilteredRecords();
  const tbody = document.getElementById('recordsTableBody');
  const emptyState = document.getElementById('emptyState');

  document.getElementById('printRecordsCount').textContent = filtered.length;
  updatePrintFilterSummary();

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  tbody.innerHTML = filtered.map((rec, index) => {
    const typeBadge = rec.type === 'صادر' ? 'badge-out' : 'badge-in';
    const statusBadge = getStatusBadgeClass(rec.status);
    const dateDisplay = rec.hijri
      ? `${escapeHTML(rec.date)}<br><small style="color:#64748b">${escapeHTML(rec.hijri)}</small>`
      : escapeHTML(rec.date);

    const attachmentDisplay = rec.link
      ? `${escapeHTML(rec.attachments)} <a href="${escapeHTML(rec.link)}" target="_blank" rel="noopener" class="no-print" title="فتح المرفق">🔗</a>`
      : escapeHTML(rec.attachments);

    const subjectDisplay = rec.notes
      ? `<strong>${escapeHTML(rec.subject)}</strong><br><small style="color:#64748b">ملاحظة: ${escapeHTML(rec.notes)}</small>`
      : `<strong>${escapeHTML(rec.subject)}</strong>`;

    return `
      <tr>
        <td>${index + 1}</td>
        <td><span class="badge ${typeBadge}">${escapeHTML(rec.type)}</span></td>
        <td><strong>${escapeHTML(rec.number)}</strong></td>
        <td>${dateDisplay}</td>
        <td>${subjectDisplay}</td>
        <td>${escapeHTML(rec.entity)}</td>
        <td><span class="badge ${statusBadge}">${escapeHTML(rec.status)}</span></td>
        <td>${escapeHTML(rec.staff || '-')}</td>
        <td>${attachmentDisplay}</td>
        <td class="no-print">
          <div class="action-btns">
            <button type="button" class="icon-btn" onclick="editRecord('${rec.id}')" title="تعديل">✏️</button>
            <button type="button" class="icon-btn del" onclick="deleteRecord('${rec.id}')" title="حذف">🗑️</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function updatePrintFilterSummary() {
  const type = document.getElementById('filterType').value;
  const status = document.getElementById('filterStatus').value;
  const from = document.getElementById('filterDateFrom').value;
  const to = document.getElementById('filterDateTo').value;

  let parts = [];
  parts.push(type === 'الكل' ? 'الصادر والوارد' : `المعاملات ${type === 'صادر' ? 'الصادرة' : 'الواردة'}`);
  if (status !== 'الكل') parts.push(`الحالة: ${status}`);
  if (from) parts.push(`من: ${from}`);
  if (to) parts.push(`إلى: ${to}`);

  document.getElementById('printFilterSummary').textContent = `نطاق التقرير: ${parts.join(' | ')}`;
}

function renderStatistics() {
  const total = records.length;
  const outgoing = records.filter(r => r.type === 'صادر').length;
  const incoming = records.filter(r => r.type === 'وارد').length;
  const pending = records.filter(r => r.status !== 'منجزة').length;
  const completed = total - pending;

  // بطاقات الواجهة الرئيسية
  document.getElementById('statTotal').textContent = total;
  document.getElementById('statOutgoing').textContent = outgoing;
  document.getElementById('statIncoming').textContent = incoming;
  document.getElementById('statPending').textContent = pending;

  // بطاقات تبويب الإحصائيات
  const outPct = total ? Math.round((outgoing / total) * 100) : 0;
  const inPct = total ? Math.round((incoming / total) * 100) : 0;
  const compPct = total ? Math.round((completed / total) * 100) : 0;

  document.getElementById('repTotal').textContent = total;
  document.getElementById('repOutgoing').textContent = `${outgoing} (${outPct}%)`;
  document.getElementById('repIncoming').textContent = `${incoming} (${inPct}%)`;
  document.getElementById('repCompletionRate').textContent = `${compPct}%`;

  // جدول الحالات
  const statuses = ['منجزة', 'تحت الإجراء', 'بانتظار الرد', 'عاجل'];
  document.getElementById('statusStatsBody').innerHTML = statuses.map(st => {
    const count = records.filter(r => r.status === st).length;
    const pct = total ? ((count / total) * 100).toFixed(1) : '0.0';
    return `
      <tr>
        <td><span class="badge ${getStatusBadgeClass(st)}">${st}</span></td>
        <td><strong>${count}</strong></td>
        <td>${pct}%</td>
        <td class="no-print">
          <div class="progress-track">
            <div class="progress-fill" style="width: ${pct}%"></div>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  // جدول أكثر الجهات تعاملاً
  const entityMap = {};
  records.forEach(r => {
    const ent = r.entity || 'غير محدد';
    if (!entityMap[ent]) entityMap[ent] = { out: 0, in: 0, total: 0 };
    if (r.type === 'صادر') entityMap[ent].out++;
    else entityMap[ent].in++;
    entityMap[ent].total++;
  });

  const sortedEntities = Object.entries(entityMap)
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 10);

  document.getElementById('entityStatsBody').innerHTML = sortedEntities.length
    ? sortedEntities.map(([ent, data]) => `
        <tr>
          <td>${escapeHTML(ent)}</td>
          <td>${data.out}</td>
          <td>${data.in}</td>
          <td><strong>${data.total}</strong></td>
        </tr>
      `).join('')
    : '<tr><td colspan="4" style="text-align:center;color:#64748b">لا توجد بيانات مسجلة بعد</td></tr>';

  // الإحصائية الشهرية
  const monthMap = {};
  records.forEach(r => {
    const ym = r.date ? r.date.slice(0, 7) : 'غير محدد';
    if (!monthMap[ym]) monthMap[ym] = { out: 0, in: 0, total: 0 };
    if (r.type === 'صادر') monthMap[ym].out++;
    else monthMap[ym].in++;
    monthMap[ym].total++;
  });

  const sortedMonths = Object.entries(monthMap).sort((a, b) => b[0].localeCompare(a[0]));
  document.getElementById('monthlyStatsBody').innerHTML = sortedMonths.length
    ? sortedMonths.map(([ym, data]) => `
        <tr>
          <td><strong>${escapeHTML(ym)}</strong></td>
          <td>${data.out}</td>
          <td>${data.in}</td>
          <td><strong>${data.total}</strong></td>
        </tr>
      `).join('')
    : '<tr><td colspan="4" style="text-align:center;color:#64748b">لا توجد بيانات شهرية بعد</td></tr>';
}

function renderAll() {
  renderRecords();
  renderStatistics();
}

function switchTab(tabId) {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  document.querySelectorAll('.tab-panel').forEach(panel => {
    panel.classList.toggle('active', panel.id === tabId);
  });
  if (tabId === 'statsTab') {
    renderStatistics();
  }
}

/* =========================================================
   الطباعة الاحترافية بدون صفحات فارغة (لابتوب + جوال)
   ========================================================= */
function printSection(section) {
  const todayStr = new Date().toLocaleDateString('ar-SA');
  document.getElementById('printCurrentDate').textContent = todayStr;
  document.getElementById('statsPrintCurrentDate').textContent = todayStr;

  document.body.classList.remove('printing-records', 'printing-stats');
  document.body.classList.add(section === 'stats' ? 'printing-stats' : 'printing-records');

  setTimeout(() => {
    window.print();
  }, 150);
}

window.addEventListener('afterprint', () => {
  document.body.classList.remove('printing-records', 'printing-stats');
});

/* =========================================================
   تصدير Excel منسق ومرتب (الصادر / الوارد / الكل / الإحصائيات)
   ========================================================= */
function exportToExcel(filterMode) {
  let dataToExport = [];
  let reportTitle = '';
  let fileName = '';

  if (filterMode === 'all') {
    dataToExport = getFilteredRecords();
    reportTitle = 'سجل المعاملات الصادرة والواردة';
    fileName = 'سجل_الصادر_والوارد.xlsx';
  } else {
    dataToExport = records.filter(r => r.type === filterMode);
    reportTitle = filterMode === 'صادر' ? 'سجل المعاملات الصادرة' : 'سجل المعاملات الواردة';
    fileName = `سجل_${filterMode}.xlsx`;
  }

  if (dataToExport.length === 0) {
    showToast('لا توجد بيانات لتصديرها في هذا القسم');
    return;
  }

  if (typeof XLSX === 'undefined') {
    showToast('يرجى التأكد من الاتصال بالإنترنت لتحميل مكتبة Excel');
    return;
  }

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };

  const wsData = [
    [`${schoolSettings.adminDept} — ${schoolSettings.schoolName}`],
    [`${reportTitle} (${schoolSettings.academicYear})`],
    [],
    ['م', 'النوع', 'رقم القيد', 'التاريخ الميلادي', 'التاريخ الهجري', 'موضوع المعاملة', 'الجهة', 'الحالة', 'الموظف المختص', 'المرفقات', 'ملاحظات']
  ];

  dataToExport.forEach((r, idx) => {
    wsData.push([
      idx + 1,
      r.type,
      r.number,
      r.date,
      r.hijri || '-',
      r.subject,
      r.entity,
      r.status,
      r.staff || '-',
      r.attachments || 'بدون',
      r.notes || '-'
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(wsData);
  ws['!views'] = [{ rightToLeft: true }];
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 10 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 10 } }
  ];

  ws['!cols'] = [
    { wch: 6 },
    { wch: 10 },
    { wch: 12 },
    { wch: 14 },
    { wch: 15 },
    { wch: 36 },
    { wch: 24 },
    { wch: 15 },
    { wch: 20 },
    { wch: 14 },
    { wch: 25 }
  ];

  styleWorksheet(ws, wsData.length, 11, 3);
  XLSX.utils.book_append_sheet(wb, ws, reportTitle.slice(0, 30));
  XLSX.writeFile(wb, fileName);
  showToast(`تم تصدير ملف ${fileName} بنجاح`);
}

function exportStatsToExcel() {
  if (typeof XLSX === 'undefined') {
    showToast('يرجى التأكد من الاتصال بالإنترنت لتحميل مكتبة Excel');
    return;
  }

  const total = records.length;
  const outgoing = records.filter(r => r.type === 'صادر').length;
  const incoming = records.filter(r => r.type === 'وارد').length;
  const done = records.filter(r => r.status === 'منجزة').length;
  const pending = total - done;

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };

  // الورقة الأولى: الملخص العام والحالات
  const summaryRows = [
    [`${schoolSettings.adminDept} — ${schoolSettings.schoolName}`],
    [`التقرير الإحصائي للصادر والوارد (${schoolSettings.academicYear})`],
    [],
    ['البيان الإحصائي', 'العدد', 'النسبة المئوية'],
    ['إجمالي المعاملات', total, '100%'],
    ['المعاملات الصادرة', outgoing, total ? `${Math.round((outgoing / total) * 100)}%` : '0%'],
    ['المعاملات الواردة', incoming, total ? `${Math.round((incoming / total) * 100)}%` : '0%'],
    ['المعاملات المنجزة', done, total ? `${Math.round((done / total) * 100)}%` : '0%'],
    ['المعاملات تحت الإجراء / المتابعة', pending, total ? `${Math.round((pending / total) * 100)}%` : '0%']
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!views'] = [{ rightToLeft: true }];
  wsSummary['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 2 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 2 } }
  ];
  wsSummary['!cols'] = [{ wch: 32 }, { wch: 15 }, { wch: 18 }];
  styleWorksheet(wsSummary, summaryRows.length, 3, 3);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'الملخص الإحصائي');

  // الورقة الثانية: إحصائية الجهات
  const entityMap = {};
  records.forEach(r => {
    const ent = r.entity || 'غير محدد';
    if (!entityMap[ent]) entityMap[ent] = { out: 0, in: 0, total: 0 };
    if (r.type === 'صادر') entityMap[ent].out++;
    else entityMap[ent].in++;
    entityMap[ent].total++;
  });

  const entityRows = [
    [`توزيع المعاملات حسب الجهات — ${schoolSettings.schoolName}`],
    ['إحصائية الصادر والوارد لكل جهة'],
    [],
    ['الجهة', 'عدد الصادر', 'عدد الوارد', 'الإجمالي']
  ];

  Object.entries(entityMap)
    .sort((a, b) => b[1].total - a[1].total)
    .forEach(([ent, d]) => {
      entityRows.push([ent, d.out, d.in, d.total]);
    });

  const wsEntities = XLSX.utils.aoa_to_sheet(entityRows);
  wsEntities['!views'] = [{ rightToLeft: true }];
  wsEntities['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } }
  ];
  wsEntities['!cols'] = [{ wch: 34 }, { wch: 15 }, { wch: 15 }, { wch: 15 }];
  styleWorksheet(wsEntities, entityRows.length, 4, 3);
  XLSX.utils.book_append_sheet(wb, wsEntities, 'إحصائية الجهات');

  XLSX.writeFile(wb, 'إحصائيات_الصادر_والوارد.xlsx');
  showToast('تم تصدير ملف الإحصائيات بنجاح');
}

function styleWorksheet(ws, totalRows, totalCols, headerRowIndex) {
  const borderThin = {
    top: { style: 'thin', color: { rgb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
    left: { style: 'thin', color: { rgb: 'CBD5E1' } },
    right: { style: 'thin', color: { rgb: 'CBD5E1' } }
  };

  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < totalCols; c++) {
      const cellRef = XLSX.utils.encode_cell({ r, c });
      if (!ws[cellRef]) continue;

      if (r === 0) {
        ws[cellRef].s = {
          font: { name: 'Tajawal', sz: 14, bold: true, color: { rgb: '0F4C5C' } },
          alignment: { horizontal: 'center', vertical: 'center' }
        };
      } else if (r === 1) {
        ws[cellRef].s = {
          font: { name: 'Tajawal', sz: 12, bold: true, color: { rgb: '334155' } },
          alignment: { horizontal: 'center', vertical: 'center' }
        };
      } else if (r === headerRowIndex) {
        ws[cellRef].s = {
          font: { name: 'Tajawal', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
          fill: { fgColor: { rgb: '0F4C5C' } },
          alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
          border: borderThin
        };
      } else if (r > headerRowIndex) {
        ws[cellRef].s = {
          font: { name: 'Tajawal', sz: 10, color: { rgb: '1E293B' } },
          fill: { fgColor: { rgb: r % 2 === 0 ? 'F8FAFC' : 'FFFFFF' } },
          alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
          border: borderThin
        };
      }
    }
  }
}

/* =========================================================
   النسخ الاحتياطي والاستعادة (JSON)
   ========================================================= */
function exportBackupJSON() {
  const payload = {
    exportedAt: new Date().toISOString(),
    settings: schoolSettings,
    records: records
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `نسخة_احتياطية_الصادر_والوارد_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('تم تحميل النسخة الاحتياطية بنجاح');
}

function importBackupJSON(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (Array.isArray(data.records)) {
        records = data.records;
        saveRecords();
      }
      if (data.settings) {
        schoolSettings = { ...schoolSettings, ...data.settings };
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(schoolSettings));
        applySettingsToUI();
      }
      renderAll();
      showToast('تمت استعادة البيانات بنجاح');
    } catch (err) {
      alert('ملف النسخة الاحتياطية غير صالح.');
    }
    event.target.value = '';
  };
  reader.readAsText(file);
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => {
    toast.classList.remove('show');
  }, 3000);
}
