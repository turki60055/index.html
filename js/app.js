
function normalizeAttachmentUrl(rawUrl) {
  const val = String(rawUrl || '').trim();
  if (!val) return '';
  if (/^https?:\/\//i.test(val)) return val;
  if (/^(drive\.google\.com|docs\.google\.com|1drv\.ms|onedrive\.live\.com|www\.)/i.test(val)) {
    return 'https://' + val;
  }
  return val;
}

function applyAttachmentHyperlinks(ws, recordsList, headerRowIndex) {
  if (!ws || !Array.isArray(recordsList)) return;
  const attachmentColIdx = 9; // العمود العاشر: المرفقات

  recordsList.forEach((rec, idx) => {
    const cleanUrl = normalizeAttachmentUrl(rec.link);
    if (!cleanUrl) return;

    const r = headerRowIndex + 1 + idx;
    const cellRef = XLSX.utils.encode_cell({ r, c: attachmentColIdx });
    if (!ws[cellRef]) return;

    const labelText = (rec.attachments && rec.attachments !== 'بدون')
      ? `${rec.attachments} (فتح المرفق)`
      : 'فتح المرفق 🔗';

    ws[cellRef].v = labelText;
    ws[cellRef].t = 's';
    ws[cellRef].l = {
      Target: cleanUrl,
      Tooltip: `اضغط لفتح المرفق: ${cleanUrl}`
    };

    // تنسيق الخلية بلون أزرق واضح وتسطير لتمييز الارتباط التشعبي في Excel
    const baseStyle = ws[cellRef].s || {};
    ws[cellRef].s = {
      ...baseStyle,
      font: {
        ...(baseStyle.font || { name: 'Traditional Arabic', sz: 11, bold: true }),
        color: { rgb: '0369A1' },
        underline: true
      }
    };
  });
}


let isHijriManuallyEdited = false;

function markHijriManualEdit() {
  const val = document.getElementById('recordHijri').value.trim();
  isHijriManuallyEdited = val.length > 0;
}

function formatGregorianToHijri(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return '';

  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return '';

  // استخدام التوقيت المحلي لتجنب إزاحة اليوم بسبب فروق التوقيت العالمية (UTC)
  const localDate = new Date(year, month - 1, day, 12, 0, 0);
  if (isNaN(localDate.getTime())) return '';

  try {
    // استخراج الأجزاء الرقمية بدقة بنظام أم القرى الرسمي (ar-SA-u-ca-islamic-umalqura)
    const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const formattedParts = formatter.formatToParts(localDate);
    let hYear = '';
    let hMonth = '';
    let hDay = '';

    formattedParts.forEach(p => {
      if (p.type === 'year') hYear = p.value;
      if (p.type === 'month') hMonth = p.value;
      if (p.type === 'day') hDay = p.value;
    });

    if (hYear && hMonth && hDay) {
      return `${hYear}/${hMonth}/${hDay} هـ`;
    }
  } catch (e) {
    console.warn('Intl Umm al-Qura fallback:', e);
  }

  return '';
}

function syncHijriFromGregorian(forceOverwrite = false) {
  const dateVal = document.getElementById('recordDate').value;
  const hijriInput = document.getElementById('recordHijri');
  if (!hijriInput) return;

  if (!dateVal) {
    if (forceOverwrite || !isHijriManuallyEdited) {
      hijriInput.value = '';
    }
    return;
  }

  const hijriStr = formatGregorianToHijri(dateVal);
  if (!hijriStr) return;

  if (forceOverwrite || !isHijriManuallyEdited || !hijriInput.value.trim()) {
    hijriInput.value = hijriStr;
    isHijriManuallyEdited = false;
  }
}

const STORAGE_KEY = 'school_correspondence_records_v1';
const SETTINGS_KEY = 'school_correspondence_settings_v1';

let records = [];
let schoolSettings = {
  adminDept: 'الإدارة العامة للتعليم',
  schoolName: 'المدرسة',
  academicYear: '1448 هـ',
  staffTitle: 'الموظف الإداري المختص',
  staffName: '',
  principalTitle: 'مدير / مديرة المدرسة',
  principalName: '',
  schoolLogo: ''
};

let currentPage = 1;
let pageSize = 10;
let isPrintingMode = false;

document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  loadRecords();
  setDefaultDate();
  suggestNextNumber();
  renderAll();
});

window.addEventListener('scroll', () => {
  const btn = document.getElementById('scrollTopBtn');
  if (!btn) return;
  if (window.scrollY > 320) {
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
});

function setDefaultDate() {
  const dateInput = document.getElementById('recordDate');
  if (dateInput && !dateInput.value) {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    dateInput.value = `${yyyy}-${mm}-${dd}`;
  }
  syncHijriFromGregorian(false);
}

/* =========================================================
   طي وفتح نموذج إضافة المعاملة لتجربة تصفح نظيفة وسلسة
   ========================================================= */
function toggleFormDrawer(forceState) {
  const wrapper = document.getElementById('formCardWrapper');
  const toggleBtn = document.getElementById('toggleFormBtn');
  if (!wrapper) return;

  const shouldOpen = typeof forceState === 'boolean'
    ? forceState
    : wrapper.classList.contains('collapsed');

  if (shouldOpen) {
    wrapper.classList.remove('collapsed');
    if (toggleBtn) toggleBtn.innerHTML = '➖ إغلاق نموذج التسجيل';
    wrapper.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } else {
    wrapper.classList.add('collapsed');
    if (toggleBtn) toggleBtn.innerHTML = '➕ إضافة معاملة جديدة';
  }
}

/* =========================================================
   إعدادات المدرسة والشعار والمسميات القابلة للتعديل
   ========================================================= */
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
  const year = schoolSettings.academicYear || '1448 هـ';
  const staffTitle = schoolSettings.staffTitle || 'الموظف الإداري المختص';
  const staff = schoolSettings.staffName || '..............................';
  const principalTitle = schoolSettings.principalTitle || 'مدير / مديرة المدرسة';
  const principal = schoolSettings.principalName || '..............................';
  const logo = schoolSettings.schoolLogo || '';

  document.getElementById('headerSchoolName').textContent =
    schoolSettings.schoolName && schoolSettings.schoolName !== 'المدرسة'
      ? `نظام الصادر والوارد — ${schoolSettings.schoolName}`
      : 'نظام إدارة الصادر والوارد المدرسي';

  document.getElementById('headerAdminName').textContent =
    schoolSettings.staffName
      ? `${staffTitle}: ${schoolSettings.staffName} | ${aDept}`
      : `${aDept} — أرشفة ومتابعة المعاملات`;

  document.getElementById('printAdminDept').textContent = aDept;
  document.getElementById('printSchoolName').textContent = sName;
  document.getElementById('printAcademicYear').textContent = year;
  document.getElementById('printStaffRoleTitle').textContent = staffTitle;
  document.getElementById('printStaffSign').textContent = `الاسم: ${staff}`;
  document.getElementById('printPrincipalRoleTitle').textContent = principalTitle;
  document.getElementById('printPrincipalSign').textContent = `الاسم: ${principal}`;

  document.getElementById('statsPrintAdminDept').textContent = aDept;
  document.getElementById('statsPrintSchoolName').textContent = sName;
  document.getElementById('statsPrintAcademicYear').textContent = year;
  document.getElementById('statsStaffRoleTitle').textContent = staffTitle;
  document.getElementById('statsStaffSign').textContent = `الاسم: ${staff}`;
  document.getElementById('statsPrincipalRoleTitle').textContent = principalTitle;
  document.getElementById('statsPrincipalSign').textContent = `الاسم: ${principal}`;

  const printLogo = document.getElementById('printCenterLogo');
  const statsLogo = document.getElementById('statsPrintCenterLogo');
  const previewWrap = document.getElementById('logoPreviewWrap');
  const previewImg = document.getElementById('logoPreviewImg');

  [printLogo, statsLogo].forEach(el => {
    if (!el) return;
    if (logo) {
      el.src = logo;
      el.classList.remove('hidden');
    } else {
      el.src = '';
      el.classList.add('hidden');
    }
  });

  if (previewWrap && previewImg) {
    if (logo) {
      previewImg.src = logo;
      previewWrap.classList.remove('hidden');
    } else {
      previewImg.src = '';
      previewWrap.classList.add('hidden');
    }
  }
}

function openSettingsModal() {
  document.getElementById('setAdminDept').value = schoolSettings.adminDept || '';
  document.getElementById('setSchoolName').value = schoolSettings.schoolName || '';
  document.getElementById('setAcademicYear').value = schoolSettings.academicYear || '';
  document.getElementById('setStaffTitle').value = schoolSettings.staffTitle || 'الموظف الإداري المختص';
  document.getElementById('setStaffName').value = schoolSettings.staffName || '';
  document.getElementById('setPrincipalTitle').value = schoolSettings.principalTitle || 'مدير / مديرة المدرسة';
  document.getElementById('setPrincipalName').value = schoolSettings.principalName || '';
  const removeBgCheckbox = document.getElementById('setRemoveLogoBg');
  if (removeBgCheckbox) removeBgCheckbox.checked = true;
  applySettingsToUI();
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
    academicYear: document.getElementById('setAcademicYear').value.trim() || '1448 هـ',
    staffTitle: document.getElementById('setStaffTitle').value.trim() || 'الموظف الإداري المختص',
    staffName: document.getElementById('setStaffName').value.trim(),
    principalTitle: document.getElementById('setPrincipalTitle').value.trim() || 'مدير / مديرة المدرسة',
    principalName: document.getElementById('setPrincipalName').value.trim(),
    schoolLogo: schoolSettings.schoolLogo || ''
  };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(schoolSettings));
  applySettingsToUI();
  closeSettingsModal();
  showToast('تم حفظ بيانات المدرسة والمسميات والشعار بنجاح');
  triggerAutoExcelSync();
}

function handleLogoUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const removeBg = document.getElementById('setRemoveLogoBg') ? document.getElementById('setRemoveLogoBg').checked : true;
  const reader = new FileReader();

  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 400;
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);

      if (removeBg) {
        try {
          const imgData = ctx.getImageData(0, 0, w, h);
          const data = imgData.data;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const minC = Math.min(r, g, b);
            const maxC = Math.max(r, g, b);
            const brightness = (r + g + b) / 3;
            const saturation = maxC - minC;

            if (brightness >= 242 && saturation <= 18) {
              data[i + 3] = 0;
            } else if (brightness >= 225 && saturation <= 22) {
              const alphaFactor = (242 - brightness) / 17;
              data[i + 3] = Math.round(data[i + 3] * Math.max(0, Math.min(1, alphaFactor)));
            }
          }
          ctx.putImageData(imgData, 0, 0);
        } catch (err) {
          console.warn('تعذر إزالة الخلفية تلقائياً لهذه الصورة:', err);
        }
      }

      schoolSettings.schoolLogo = canvas.toDataURL('image/png');
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(schoolSettings));
      applySettingsToUI();
      showToast(removeBg ? 'تمت إضافة الشعار وإزالة الخلفية بنجاح' : 'تمت إضافة الشعار بنجاح');
    };
    img.src = e.target.result;
  };

  reader.readAsDataURL(file);
}

function clearSchoolLogo() {
  schoolSettings.schoolLogo = '';
  const fileInput = document.getElementById('setSchoolLogo');
  if (fileInput) fileInput.value = '';
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(schoolSettings));
  applySettingsToUI();
  showToast('تم حذف شعار المدرسة');
}

/* =========================================================
   إدارة المعاملات (إضافة، تعديل، حذف، مسح الحقول)
   ========================================================= */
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
    hijri: (document.getElementById('recordHijri').value.trim() || formatGregorianToHijri(document.getElementById('recordDate').value)),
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
  currentPage = 1;
  renderAll();
  toggleFormDrawer(false);
  triggerAutoExcelSync();
}

function editRecord(id) {
  const rec = records.find(r => r.id === id);
  if (!rec) return;

  toggleFormDrawer(true);

  document.getElementById('recordId').value = rec.id;
  document.getElementById('recordType').value = rec.type;
  document.getElementById('recordNumber').value = rec.number;
  document.getElementById('recordDate').value = rec.date;
  document.getElementById('recordHijri').value = rec.hijri || formatGregorianToHijri(rec.date) || '';
  isHijriManuallyEdited = Boolean(rec.hijri);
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
}

function deleteRecord(id) {
  if (!confirm('هل أنت متأكد من حذف هذه المعاملة من البرنامج؟ (لن يتم حذفها من ملف Excel المرتبط)')) return;
  records = records.filter(r => r.id !== id);
  saveRecords();
  renderAll();
  showToast('تم حذف المعاملة من البرنامج وبقيت محفوظة في ملف Excel');
}

function resetForm() {
  const wasEditing = Boolean(document.getElementById('recordId').value);
  const form = document.getElementById('recordForm');
  if (form) form.reset();

  document.getElementById('recordId').value = '';
  document.getElementById('recordNumber').value = '';
  isHijriManuallyEdited = false;
  document.getElementById('recordHijri').value = '';
  document.getElementById('recordSubject').value = '';
  document.getElementById('recordEntity').value = '';
  document.getElementById('recordStaff').value = '';
  document.getElementById('recordAttachments').value = '';
  document.getElementById('recordLink').value = '';
  document.getElementById('recordNotes').value = '';

  document.getElementById('formTitle').textContent = '➕ تسجيل معاملة جديدة';
  document.getElementById('submitBtn').textContent = '💾 حفظ المعاملة';
  document.getElementById('cancelEditBtn').classList.add('hidden');
  setDefaultDate();
  suggestNextNumber();

  if (wasEditing) {
    toggleFormDrawer(false);
  }
}

/* =========================================================
   البحث والفلترة وترقيم الصفحات
   ========================================================= */
function onFilterChange() {
  currentPage = 1;
  renderRecords();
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
  currentPage = 1;
  renderRecords();
}

function changePageSize() {
  const val = document.getElementById('pageSizeSelect').value;
  pageSize = val === 'all' ? 'all' : parseInt(val, 10) || 10;
  currentPage = 1;
  renderRecords();
}

function goToPage(page) {
  currentPage = page;
  renderRecords();
  const tableCard = document.querySelector('.table-card');
  if (tableCard) {
    tableCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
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
  const paginationBar = document.getElementById('paginationBar');
  const paginationInfo = document.getElementById('paginationInfo');
  const paginationControls = document.getElementById('paginationControls');

  document.getElementById('printRecordsCount').textContent = filtered.length;
  updatePrintFilterSummary();

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    emptyState.classList.remove('hidden');
    if (paginationBar) paginationBar.classList.add('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  if (paginationBar) paginationBar.classList.remove('hidden');

  const totalItems = filtered.length;
  const effectiveSize = (isPrintingMode || pageSize === 'all') ? totalItems : pageSize;
  const totalPages = Math.max(1, Math.ceil(totalItems / effectiveSize));
  if (currentPage > totalPages) currentPage = totalPages;

  const startIdx = (currentPage - 1) * effectiveSize;
  const endIdx = Math.min(startIdx + effectiveSize, totalItems);
  const pageItems = filtered.slice(startIdx, endIdx);

  tbody.innerHTML = pageItems.map((rec, idx) => {
    const serial = startIdx + idx + 1;
    const typeBadge = rec.type === 'صادر' ? 'badge-out' : 'badge-in';
    const statusBadge = getStatusBadgeClass(rec.status);
    const dateDisplay = rec.hijri
      ? `${escapeHTML(rec.date)}<br><small style="color:#475569">${escapeHTML(rec.hijri)}</small>`
      : escapeHTML(rec.date);

    const attachmentDisplay = rec.link
      ? `${escapeHTML(rec.attachments)} <a href="${escapeHTML(rec.link)}" target="_blank" rel="noopener" class="no-print" title="فتح المرفق">🔗</a>`
      : escapeHTML(rec.attachments);

    const subjectDisplay = rec.notes
      ? `<strong>${escapeHTML(rec.subject)}</strong><br><small class="no-print" style="color:#475569">ملاحظة: ${escapeHTML(rec.notes)}</small>`
      : `<strong>${escapeHTML(rec.subject)}</strong>`;

    return `
      <tr class="clickable-row" data-id="${escapeHTML(rec.id)}" title="اضغط لمعاينة تفاصيل المعاملة">
        <td>${serial}</td>
        <td><span class="badge ${typeBadge}">${escapeHTML(rec.type)}</span></td>
        <td><strong>${escapeHTML(rec.number)}</strong></td>
        <td>${dateDisplay}</td>
        <td>${subjectDisplay}</td>
        <td>${escapeHTML(rec.entity)}</td>
        <td><span class="badge ${statusBadge}">${escapeHTML(rec.status)}</span></td>
        <td class="no-print">${escapeHTML(rec.staff || '-')}</td>
        <td>${attachmentDisplay}</td>
        <td class="print-only-col">${escapeHTML(rec.notes || '-')}</td>
        <td class="no-print">
          <div class="action-btns">
            <button type="button" class="icon-btn" onclick="editRecord('${rec.id}')" title="تعديل">✏️</button>
            <button type="button" class="icon-btn del" onclick="deleteRecord('${rec.id}')" title="حذف">🗑️</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('tr.clickable-row').forEach(tr => {
    tr.addEventListener('click', (e) => {
      if (e.target.closest('button') || e.target.closest('a')) return;
      openRecordPreview(tr.dataset.id);
    });
  });

  if (paginationInfo) {
    paginationInfo.textContent = `عرض ${startIdx + 1} - ${endIdx} من أصل ${totalItems} معاملة`;
  }

  if (paginationControls) {
    if (totalPages <= 1) {
      paginationControls.innerHTML = '';
    } else {
      let btns = `<button type="button" class="page-btn" ${currentPage === 1 ? 'disabled' : ''} onclick="goToPage(${currentPage - 1})">السابق</button>`;
      const maxButtons = 5;
      let startPage = Math.max(1, currentPage - 2);
      let endPage = Math.min(totalPages, startPage + maxButtons - 1);
      if (endPage - startPage < maxButtons - 1) {
        startPage = Math.max(1, endPage - maxButtons + 1);
      }

      for (let p = startPage; p <= endPage; p++) {
        btns += `<button type="button" class="page-btn ${p === currentPage ? 'active' : ''}" onclick="goToPage(${p})">${p}</button>`;
      }
      btns += `<button type="button" class="page-btn" ${currentPage === totalPages ? 'disabled' : ''} onclick="goToPage(${currentPage + 1})">التالي</button>`;
      paginationControls.innerHTML = btns;
    }
  }
}

/* =========================================================
   معاينة المعاملة (للجوال واللابتوب)
   ========================================================= */
function openRecordPreview(id) {
  const rec = records.find(r => r.id === id);
  if (!rec) return;

  const modal = document.getElementById('previewModal');
  const title = document.getElementById('previewModalTitle');
  const body = document.getElementById('previewModalBody');
  const editBtn = document.getElementById('previewEditBtn');

  title.textContent = `📄 معاينة معاملة (${rec.type}) رقم: ${escapeHTML(rec.number)}`;

  const linkHtml = rec.link
    ? `<a href="${escapeHTML(rec.link)}" target="_blank" rel="noopener">فتح المرفق السحابي 🔗</a>`
    : 'لا يوجد رابط مرفق';

  body.innerHTML = `
    <div class="preview-item">
      <span class="preview-label">نوع المعاملة</span>
      <span class="preview-value"><span class="badge ${rec.type === 'صادر' ? 'badge-out' : 'badge-in'}">${escapeHTML(rec.type)}</span></span>
    </div>
    <div class="preview-item">
      <span class="preview-label">رقم القيد / المعاملة</span>
      <span class="preview-value">${escapeHTML(rec.number)}</span>
    </div>
    <div class="preview-item">
      <span class="preview-label">التاريخ الميلادي</span>
      <span class="preview-value">${escapeHTML(rec.date || '-')}</span>
    </div>
    <div class="preview-item">
      <span class="preview-label">التاريخ الهجري</span>
      <span class="preview-value">${escapeHTML(rec.hijri || '-')}</span>
    </div>
    <div class="preview-item full-row">
      <span class="preview-label">موضوع المعاملة</span>
      <span class="preview-value">${escapeHTML(rec.subject || '-')}</span>
    </div>
    <div class="preview-item">
      <span class="preview-label">الجهة</span>
      <span class="preview-value">${escapeHTML(rec.entity || '-')}</span>
    </div>
    <div class="preview-item">
      <span class="preview-label">حالة المعاملة</span>
      <span class="preview-value"><span class="badge ${getStatusBadgeClass(rec.status)}">${escapeHTML(rec.status)}</span></span>
    </div>
    <div class="preview-item">
      <span class="preview-label">الموظف المختص / المستلم</span>
      <span class="preview-value">${escapeHTML(rec.staff || '-')}</span>
    </div>
    <div class="preview-item">
      <span class="preview-label">المرفقات</span>
      <span class="preview-value">${escapeHTML(rec.attachments || 'بدون')}</span>
    </div>
    <div class="preview-item full-row">
      <span class="preview-label">رابط المرفق</span>
      <span class="preview-value">${linkHtml}</span>
    </div>
    <div class="preview-item full-row">
      <span class="preview-label">ملاحظات إضافية</span>
      <span class="preview-value">${escapeHTML(rec.notes || 'لا توجد ملاحظات')}</span>
    </div>
  `;

  editBtn.onclick = () => {
    closePreviewModal();
    editRecord(rec.id);
  };

  modal.classList.remove('hidden');
}

function closePreviewModal() {
  const modal = document.getElementById('previewModal');
  if (modal) modal.classList.add('hidden');
}

function handleBackdropClick(event, modalId) {
  if (event.target && event.target.id === modalId) {
    event.target.classList.add('hidden');
  }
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

/* =========================================================
   الإحصائيات في الواجهة
   ========================================================= */
function renderStatistics() {
  const total = records.length;
  const outgoing = records.filter(r => r.type === 'صادر').length;
  const incoming = records.filter(r => r.type === 'وارد').length;
  const pending = records.filter(r => r.status !== 'منجزة').length;
  const completed = total - pending;

  document.getElementById('statTotal').textContent = total;
  document.getElementById('statOutgoing').textContent = outgoing;
  document.getElementById('statIncoming').textContent = incoming;
  document.getElementById('statPending').textContent = pending;

  const outPct = total ? Math.round((outgoing / total) * 100) : 0;
  const inPct = total ? Math.round((incoming / total) * 100) : 0;
  const compPct = total ? Math.round((completed / total) * 100) : 0;

  document.getElementById('repTotal').textContent = total;
  document.getElementById('repOutgoing').textContent = `${outgoing} (${outPct}%)`;
  document.getElementById('repIncoming').textContent = `${incoming} (${inPct}%)`;
  document.getElementById('repCompletionRate').textContent = `${compPct}%`;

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
    : '<tr><td colspan="4" style="text-align:center;color:#475569">لا توجد بيانات مسجلة بعد</td></tr>';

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
    : '<tr><td colspan="4" style="text-align:center;color:#475569">لا توجد بيانات شهرية بعد</td></tr>';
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
   الطباعة الاحترافية A4 بدون صفحات فارغة
   ========================================================= */

function openPrintChoiceModal() {
  const modal = document.getElementById('printChoiceModal');
  if (modal) modal.classList.remove('hidden');
}

function closePrintChoiceModal() {
  const modal = document.getElementById('printChoiceModal');
  if (modal) modal.classList.add('hidden');
}

function executeRecordsPrint(mode) {
  closePrintChoiceModal();
  if (mode === 'records-with-stats') {
    printSection('both');
  } else {
    printSection('records');
  }
}

function printSection(section) {
  isPrintingMode = true;
  if (section === 'records' || section === 'both') {
    renderRecords();
  }
  if (section === 'stats' || section === 'both') {
    renderStatistics();
  }

  const todayStr = new Date().toLocaleDateString('ar-SA');
  document.getElementById('printCurrentDate').textContent = todayStr;
  document.getElementById('statsPrintCurrentDate').textContent = todayStr;

  document.body.classList.remove('printing-records', 'printing-stats', 'printing-both');
  if (section === 'stats') {
    document.body.classList.add('printing-stats');
  } else if (section === 'both') {
    document.body.classList.add('printing-both');
  } else {
    document.body.classList.add('printing-records');
  }

  setTimeout(() => {
    window.print();
  }, 150);
}

window.addEventListener('afterprint', () => {
  isPrintingMode = false;
  document.body.classList.remove('printing-records', 'printing-stats', 'printing-both');
  renderRecords();
});

/* =========================================================
   تصدير Excel المنسق (خط عربي رسمي بولد غامق)
   ========================================================= */
function appendCompleteStatsSheets(wb) {
  const total = records.length;
  const outgoing = records.filter(r => r.type === 'صادر').length;
  const incoming = records.filter(r => r.type === 'وارد').length;
  const done = records.filter(r => r.status === 'منجزة').length;
  const inProgress = records.filter(r => r.status === 'تحت الإجراء').length;
  const waiting = records.filter(r => r.status === 'بانتظار الرد').length;
  const urgent = records.filter(r => r.status === 'عاجل').length;
  const pendingTotal = total - done;

  const pct = (val) => (total ? `${((val / total) * 100).toFixed(1)}%` : '0.0%');

  const summaryRows = [
    [`${schoolSettings.adminDept} — ${schoolSettings.schoolName}`],
    [`التقرير الإحصائي الشامل لحركة الصادر والوارد (${schoolSettings.academicYear})`],
    [],
    ['القسم', 'البيان الإحصائي', 'العدد', 'النسبة المئوية'],
    ['الملخص العام', 'إجمالي جميع المعاملات المسجلة', total, total ? '100%' : '0%'],
    ['حسب النوع', 'المعاملات الصادرة', outgoing, pct(outgoing)],
    ['حسب النوع', 'المعاملات الواردة', incoming, pct(incoming)],
    ['حسب الإنجاز', 'المعاملات المنجزة / المحفوظة', done, pct(done)],
    ['حسب الإنجاز', 'إجمالي المعاملات غير المنجزة (للمتابعة)', pendingTotal, pct(pendingTotal)],
    ['تفصيل الحالات', 'حالة: منجزة', done, pct(done)],
    ['تفصيل الحالات', 'حالة: تحت الإجراء', inProgress, pct(inProgress)],
    ['تفصيل الحالات', 'حالة: بانتظار الرد', waiting, pct(waiting)],
    ['تفصيل الحالات', 'حالة: عاجل', urgent, pct(urgent)]
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!views'] = [{ rightToLeft: true }];
  wsSummary['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } }
  ];
  wsSummary['!cols'] = [{ wch: 18 }, { wch: 36 }, { wch: 14 }, { wch: 16 }];
  styleWorksheet(wsSummary, summaryRows.length, 4, 3);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'إحصائيات الملخص والحالات');

  const entityMap = {};
  records.forEach(r => {
    const ent = r.entity || 'غير محدد';
    if (!entityMap[ent]) {
      entityMap[ent] = { out: 0, in: 0, done: 0, pending: 0, total: 0 };
    }
    if (r.type === 'صادر') entityMap[ent].out++;
    else entityMap[ent].in++;

    if (r.status === 'منجزة') entityMap[ent].done++;
    else entityMap[ent].pending++;

    entityMap[ent].total++;
  });

  const entityRows = [
    [`${schoolSettings.adminDept} — ${schoolSettings.schoolName}`],
    [`إحصائية المعاملات حسب الجهات (${schoolSettings.academicYear})`],
    [],
    ['م', 'اسم الجهة', 'الصادر', 'الوارد', 'المنجز', 'تحت المتابعة', 'الإجمالي', 'النسبة من الكل']
  ];

  const sortedEntities = Object.entries(entityMap).sort((a, b) => b[1].total - a[1].total);
  if (sortedEntities.length === 0) {
    entityRows.push([1, 'لا توجد بيانات مسجلة', 0, 0, 0, 0, 0, '0%']);
  } else {
    sortedEntities.forEach(([ent, d], i) => {
      entityRows.push([i + 1, ent, d.out, d.in, d.done, d.pending, d.total, pct(d.total)]);
    });
    entityRows.push(['-', 'الإجمالي العام', outgoing, incoming, done, pendingTotal, total, total ? '100%' : '0%']);
  }

  const wsEntities = XLSX.utils.aoa_to_sheet(entityRows);
  wsEntities['!views'] = [{ rightToLeft: true }];
  wsEntities['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } }
  ];
  wsEntities['!cols'] = [
    { wch: 6 }, { wch: 32 }, { wch: 12 }, { wch: 12 },
    { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 16 }
  ];
  styleWorksheet(wsEntities, entityRows.length, 8, 3);
  XLSX.utils.book_append_sheet(wb, wsEntities, 'إحصائية الجهات');

  const monthMap = {};
  records.forEach(r => {
    const ym = r.date ? r.date.slice(0, 7) : 'غير محدد';
    if (!monthMap[ym]) {
      monthMap[ym] = { out: 0, in: 0, done: 0, pending: 0, total: 0 };
    }
    if (r.type === 'صادر') monthMap[ym].out++;
    else monthMap[ym].in++;

    if (r.status === 'منجزة') monthMap[ym].done++;
    else monthMap[ym].pending++;

    monthMap[ym].total++;
  });

  const monthRows = [
    [`${schoolSettings.adminDept} — ${schoolSettings.schoolName}`],
    [`الحركة الشهرية للصادر والوارد (${schoolSettings.academicYear})`],
    [],
    ['م', 'الشهر / السنة', 'الصادر', 'الوارد', 'المنجز', 'تحت المتابعة', 'الإجمالي الشهري', 'النسبة']
  ];

  const sortedMonths = Object.entries(monthMap).sort((a, b) => b[0].localeCompare(a[0]));
  if (sortedMonths.length === 0) {
    monthRows.push([1, 'لا توجد بيانات مسجلة', 0, 0, 0, 0, 0, '0%']);
  } else {
    sortedMonths.forEach(([ym, d], i) => {
      monthRows.push([i + 1, ym, d.out, d.in, d.done, d.pending, d.total, pct(d.total)]);
    });
    monthRows.push(['-', 'الإجمالي العام', outgoing, incoming, done, pendingTotal, total, total ? '100%' : '0%']);
  }

  const wsMonths = XLSX.utils.aoa_to_sheet(monthRows);
  wsMonths['!views'] = [{ rightToLeft: true }];
  wsMonths['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } }
  ];
  wsMonths['!cols'] = [
    { wch: 6 }, { wch: 18 }, { wch: 12 }, { wch: 12 },
    { wch: 12 }, { wch: 14 }, { wch: 15 }, { wch: 14 }
  ];
  styleWorksheet(wsMonths, monthRows.length, 8, 3);
  XLSX.utils.book_append_sheet(wb, wsMonths, 'الإحصائية الشهرية');
}

function exportToExcel(filterMode) {
  let dataToExport = [];
  let reportTitle = '';
  let fileName = '';

  if (filterMode === 'all') {
    dataToExport = getFilteredRecords();
    reportTitle = 'سجل المعاملات الصادرة والواردة المعروض';
    fileName = 'سجل_الصادر_والوارد_المعروض.xlsx';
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
    { wch: 6 }, { wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 15 },
    { wch: 36 }, { wch: 24 }, { wch: 15 }, { wch: 20 }, { wch: 14 }, { wch: 25 }
  ];

  styleWorksheet(ws, wsData.length, 11, 3);
  applyAttachmentHyperlinks(ws, dataToExport, 3);
  XLSX.utils.book_append_sheet(wb, ws, reportTitle.slice(0, 30));
  XLSX.writeFile(wb, fileName);
  showToast(`تم تصدير ملف ${fileName} بنجاح`);
}

function exportStatsToExcel() {
  if (typeof XLSX === 'undefined') {
    showToast('يرجى التأكد من الاتصال بالإنترنت لتحميل مكتبة Excel');
    return;
  }

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  appendCompleteStatsSheets(wb);
  XLSX.writeFile(wb, 'إحصائيات_الصادر_والوارد_الشاملة.xlsx');
  showToast('تم تصدير كامل بيانات الإحصائيات (الملخص + الحالات + الجهات + الشهرية) بنجاح');
}

function exportUnifiedWorkbook() {
  if (typeof XLSX === 'undefined') {
    showToast('يرجى التأكد من الاتصال بالإنترنت لتحميل مكتبة Excel');
    return;
  }

  if (records.length === 0) {
    showToast('لا توجد معاملات مسجلة لتصديرها في الملف الشامل');
    return;
  }

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };

  const headers = ['م', 'النوع', 'رقم القيد', 'التاريخ الميلادي', 'التاريخ الهجري', 'موضوع المعاملة', 'الجهة', 'الحالة', 'الموظف المختص', 'المرفقات', 'ملاحظات'];
  const colsWidth = [
    { wch: 6 }, { wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 15 },
    { wch: 36 }, { wch: 24 }, { wch: 15 }, { wch: 20 }, { wch: 14 }, { wch: 25 }
  ];

  function addRecordsSheet(list, titleText, sheetName) {
    const rows = [
      [`${schoolSettings.adminDept} — ${schoolSettings.schoolName}`],
      [`${titleText} (${schoolSettings.academicYear})`],
      [],
      headers
    ];
    list.forEach((r, idx) => {
      rows.push([
        idx + 1, r.type, r.number, r.date, r.hijri || '-',
        r.subject, r.entity, r.status, r.staff || '-',
        r.attachments || 'بدون', r.notes || '-'
      ]);
    });
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!views'] = [{ rightToLeft: true }];
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 10 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 10 } }
    ];
    ws['!cols'] = colsWidth;
    styleWorksheet(ws, rows.length, 11, 3);
    applyAttachmentHyperlinks(ws, list, 3);
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 30));
  }

  addRecordsSheet(records, 'سجل جميع المعاملات (الصادر والوارد)', 'الكل');
  addRecordsSheet(records.filter(r => r.type === 'صادر'), 'سجل المعاملات الصادرة', 'الصادر');
  addRecordsSheet(records.filter(r => r.type === 'وارد'), 'سجل المعاملات الواردة', 'الوارد');

  appendCompleteStatsSheets(wb);

  XLSX.writeFile(wb, 'الملف_الشامل_للصادر_والوارد_والإحصائيات.xlsx');
  showToast('تم تصدير الملف الشامل متضمناً الكل والصادر والوارد وكامل الإحصائيات');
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
          font: { name: 'Traditional Arabic', sz: 15, bold: true, color: { rgb: '0F4C5C' } },
          alignment: { horizontal: 'center', vertical: 'center' }
        };
      } else if (r === 1) {
        ws[cellRef].s = {
          font: { name: 'Traditional Arabic', sz: 13, bold: true, color: { rgb: '334155' } },
          alignment: { horizontal: 'center', vertical: 'center' }
        };
      } else if (r === headerRowIndex) {
        ws[cellRef].s = {
          font: { name: 'Traditional Arabic', sz: 12, bold: true, color: { rgb: 'FFFFFF' } },
          fill: { fgColor: { rgb: '0F4C5C' } },
          alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
          border: borderThin
        };
      } else if (r > headerRowIndex) {
        const isTotalRow = r === totalRows - 1 && String(ws[cellRef].v || '').includes('الإجمالي');
        ws[cellRef].s = {
          font: { name: 'Traditional Arabic', sz: 11, bold: true, color: { rgb: '0F172A' } },
          fill: { fgColor: { rgb: isTotalRow ? 'E6F2F5' : (r % 2 === 0 ? 'F8FAFC' : 'FFFFFF') } },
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
      currentPage = 1;
      renderAll();
      showToast('تمت استعادة البيانات بنجاح');
      triggerAutoExcelSync();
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





/* =========================================================
   المزامنة التلقائية الفورية (Auto-Sync) مع ملف Excel المرتبط
   ========================================================= */
const EXCEL_HANDLE_DB = 'school_excel_link_db_v1';
const EXCEL_HANDLE_STORE = 'handles';
const EXCEL_HANDLE_KEY = 'linked_xlsx_handle';

let linkedExcelFileHandle = null;
let isSyncingExcel = false;
let pendingExcelSync = false;
let autoSyncTimer = null;

function openHandleDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('IndexedDB not supported'));
    const req = indexedDB.open(EXCEL_HANDLE_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(EXCEL_HANDLE_STORE)) {
        db.createObjectStore(EXCEL_HANDLE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveExcelHandleToDB(handle) {
  try {
    const db = await openHandleDB();
    const tx = db.transaction(EXCEL_HANDLE_STORE, 'readwrite');
    tx.objectStore(EXCEL_HANDLE_STORE).put(handle, EXCEL_HANDLE_KEY);
  } catch (e) {
    console.warn('Could not persist file handle:', e);
  }
}

async function loadExcelHandleFromDB() {
  try {
    const db = await openHandleDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(EXCEL_HANDLE_STORE, 'readonly');
      const req = tx.objectStore(EXCEL_HANDLE_STORE).get(EXCEL_HANDLE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

async function clearExcelHandleFromDB() {
  linkedExcelFileHandle = null;
  try {
    const db = await openHandleDB();
    const tx = db.transaction(EXCEL_HANDLE_STORE, 'readwrite');
    tx.objectStore(EXCEL_HANDLE_STORE).delete(EXCEL_HANDLE_KEY);
  } catch (e) {
    console.warn(e);
  }
  updateLinkedExcelUI();
  showToast('تم فك ارتباط ملف Excel؛ توقفت المزامنة التلقائية');
}

async function verifyHandlePermission(handle, withWrite = true, allowPrompt = true) {
  if (!handle) return false;
  const opts = { mode: withWrite ? 'readwrite' : 'read' };
  const currentPerm = await handle.queryPermission(opts);
  if (currentPerm === 'granted') return true;
  if (allowPrompt) {
    const reqPerm = await handle.requestPermission(opts);
    return reqPerm === 'granted';
  }
  return false;
}

function updateLinkedExcelUI(customText) {
  const badge = document.getElementById('linkedExcelStatus');
  const unlinkBtn = document.getElementById('unlinkExcelBtn');
  if (!badge) return;

  if (linkedExcelFileHandle && linkedExcelFileHandle.name) {
    badge.textContent = customText || `⚡ مزامنة تلقائية مفعّلة مع: ${linkedExcelFileHandle.name} (إضافة وتعديل تلقائي فقط — الحذف من داخل Excel فقط)`;
    if (unlinkBtn) unlinkBtn.classList.remove('hidden');
  } else {
    badge.textContent = customText || 'لم يتم ربط ملف Excel بعد — اضغط "اختيار / ربط ملف Excel" لتفعيل التحديث التلقائي الفوري';
    if (unlinkBtn) unlinkBtn.classList.add('hidden');
  }
}

function triggerAutoExcelSync() {
  if (!linkedExcelFileHandle) return;
  if (autoSyncTimer) clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(() => {
    syncLinkedExcelNow(true);
  }, 200);
}

async function selectTargetExcelFile() {
  if (!window.showSaveFilePicker && !window.showOpenFilePicker) {
    showToast('متصفح الجوال/الحالي لا يدعم الكتابة المباشرة على ملفات الجهاز؛ استخدم Chrome أو Edge على اللابتوب');
    return;
  }

  let chosenHandle = null;
  try {
    if (window.showOpenFilePicker) {
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        types: [{
          description: 'ملف إكسل Excel (.xlsx)',
          accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] }
        }]
      });
      chosenHandle = handle;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') {
      try {
        if (window.showSaveFilePicker) {
          chosenHandle = await window.showSaveFilePicker({
            suggestedName: 'سجل_الصادر_والوارد_المتزامن.xlsx',
            types: [{
              description: 'ملف إكسل Excel (.xlsx)',
              accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] }
            }]
          });
        }
      } catch (e2) {
        return;
      }
    }
  }

  if (!chosenHandle && window.showSaveFilePicker) {
    try {
      chosenHandle = await window.showSaveFilePicker({
        suggestedName: 'سجل_الصادر_والوارد_المتزامن.xlsx',
        types: [{
          description: 'ملف إكسل Excel (.xlsx)',
          accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] }
        }]
      });
    } catch (e) {
      return;
    }
  }

  if (chosenHandle) {
    const granted = await verifyHandlePermission(chosenHandle, true, true);
    if (!granted) {
      showToast('يرجى السماح بصلاحية التعديل على الملف المختار');
      return;
    }
    linkedExcelFileHandle = chosenHandle;
    await saveExcelHandleToDB(chosenHandle);
    updateLinkedExcelUI();
    await syncLinkedExcelNow(false, true);
  }
}

function parseExistingRecordsFromWorkbook(wb) {
  const sheetName = wb.SheetNames.find(n => n.includes('الكل') || n.includes('سجل')) || wb.SheetNames[0];
  if (!sheetName) return [];
  const ws = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const parsed = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length < 6) continue;
    const typeVal = String(row[1] || '').trim();
    const numVal = String(row[2] || '').trim();
    const dateVal = String(row[3] || '').trim();
    const subjVal = String(row[5] || '').trim();

    if ((typeVal === 'صادر' || typeVal === 'وارد') && numVal && subjVal) {
      const attCellRef = XLSX.utils.encode_cell({ r: i, c: 9 });
      const attCell = ws[attCellRef];
      const extractedLink = (attCell && attCell.l && attCell.l.Target) ? String(attCell.l.Target).trim() : '';
      const rawAttText = String(row[9] || '').trim();
      const cleanedAttText = rawAttText
        .replace(/\s*\(فتح المرفق\)/g, '')
        .replace(/فتح المرفق\s*🔗?/g, '')
        .trim() || (extractedLink ? 'مرفق سحابي' : 'بدون');

      parsed.push({
        id: `${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        type: typeVal,
        number: numVal,
        date: dateVal || new Date().toISOString().slice(0, 10),
        hijri: String(row[4] || '').trim() === '-' ? '' : String(row[4] || '').trim(),
        subject: subjVal,
        entity: String(row[6] || '').trim() || 'غير محدد',
        status: String(row[7] || '').trim() || 'منجزة',
        staff: String(row[8] || '').trim() === '-' ? '' : String(row[8] || '').trim(),
        attachments: cleanedAttText,
        link: extractedLink,
        notes: String(row[10] || '').trim() === '-' ? '' : String(row[10] || '').trim(),
        updatedAt: new Date().toISOString()
      });
    }
  }
  return parsed;
}

async function syncLinkedExcelNow(isSilentAuto = false, mergeExistingOnFirstLink = false) {
  if (typeof XLSX === 'undefined') {
    if (!isSilentAuto) showToast('يرجى التأكد من الاتصال بالإنترنت لتحميل مكتبة Excel');
    return false;
  }

  if (!linkedExcelFileHandle) {
    linkedExcelFileHandle = await loadExcelHandleFromDB();
    updateLinkedExcelUI();
  }

  if (!linkedExcelFileHandle) {
    if (!isSilentAuto) {
      await selectTargetExcelFile();
    }
    return Boolean(linkedExcelFileHandle);
  }

  if (isSyncingExcel) {
    pendingExcelSync = true;
    return true;
  }

  isSyncingExcel = true;
  try {
    const granted = await verifyHandlePermission(linkedExcelFileHandle, true, !isSilentAuto);
    if (!granted) {
      updateLinkedExcelUI(`⚠️ بانتظار السماح بتحديث الملف (${linkedExcelFileHandle.name}) — اضغط "مزامنة يدوية الآن" مرة واحدة لتفعيل الصلاحية`);
      if (!isSilentAuto) showToast('يرجى منح صلاحية الكتابة للملف المختار');
      return false;
    }

    // قراءة السجلات الحالية في ملف Excel والحفاظ عليها دائماً (الحذف في البرنامج لا يحذف من Excel)
    const file = await linkedExcelFileHandle.getFile();
    const arrayBuffer = await file.arrayBuffer();
    let existingExcelList = [];
    if (arrayBuffer.byteLength > 0) {
      const existingWb = XLSX.read(arrayBuffer, { type: 'array' });
      existingExcelList = parseExistingRecordsFromWorkbook(existingWb);
    }

    if (mergeExistingOnFirstLink && existingExcelList.length > 0) {
      const appMap = new Map();
      records.forEach(r => appMap.set(`${r.type}__${r.number}`, r));
      existingExcelList.forEach(item => {
        const key = `${item.type}__${item.number}`;
        if (!appMap.has(key)) {
          appMap.set(key, item);
        }
      });
      records = Array.from(appMap.values());
      saveRecords();
      renderAll();
    }

    // بناء قائمة ملف Excel بحيث تضم:
    // 1) كل السجلات الموجودة مسبقاً في ملف Excel (حتى لو حُذفت من واجهة البرنامج)
    // 2) إضافة أو تحديث معاملات البرنامج الحالية فقط دون حذف أي سجل من ملف Excel
    const excelCombinedMap = new Map();
    existingExcelList.forEach(item => {
      excelCombinedMap.set(`${item.type}__${item.number}`, item);
    });
    records.forEach(r => {
      const key = `${r.type}__${r.number}`;
      if (excelCombinedMap.has(key)) {
        excelCombinedMap.set(key, { ...excelCombinedMap.get(key), ...r });
      } else {
        excelCombinedMap.set(key, r);
      }
    });
    const recordsForExcel = Array.from(excelCombinedMap.values());

    // كتابة السجلات المدمجة (إضافة وتعديل فقط دون حذف) في ملف Excel المرتبط
    const newWb = XLSX.utils.book_new();
    newWb.Workbook = { Views: [{ RTL: true }] };

    const headers = ['م', 'النوع', 'رقم القيد', 'التاريخ الميلادي', 'التاريخ الهجري', 'موضوع المعاملة', 'الجهة', 'الحالة', 'الموظف المختص', 'المرفقات', 'ملاحظات'];
    const colsWidth = [
      { wch: 6 }, { wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 15 },
      { wch: 36 }, { wch: 24 }, { wch: 15 }, { wch: 20 }, { wch: 14 }, { wch: 25 }
    ];

    function buildSheet(list, titleText, sheetName) {
      const rows = [
        [`${schoolSettings.adminDept} — ${schoolSettings.schoolName}`],
        [`${titleText} (${schoolSettings.academicYear})`],
        [],
        headers
      ];
      list.forEach((r, idx) => {
        rows.push([
          idx + 1, r.type, r.number, r.date, r.hijri || '-',
          r.subject, r.entity, r.status, r.staff || '-',
          r.attachments || 'بدون', r.notes || '-'
        ]);
      });
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!views'] = [{ rightToLeft: true }];
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 10 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 10 } }
      ];
      ws['!cols'] = colsWidth;
      styleWorksheet(ws, rows.length, 11, 3);
      applyAttachmentHyperlinks(ws, list, 3);
      XLSX.utils.book_append_sheet(newWb, ws, sheetName.slice(0, 30));
    }

    buildSheet(recordsForExcel, 'سجل جميع المعاملات (الصادر والوارد)', 'الكل');
    buildSheet(recordsForExcel.filter(r => r.type === 'صادر'), 'سجل المعاملات الصادرة', 'الصادر');
    buildSheet(recordsForExcel.filter(r => r.type === 'وارد'), 'سجل المعاملات الواردة', 'الوارد');
    appendCompleteStatsSheets(newWb);

    const outBuffer = XLSX.write(newWb, { bookType: 'xlsx', type: 'array' });
    const writable = await linkedExcelFileHandle.createWritable();
    await writable.write(new Blob([outBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    await writable.close();

    const timeStr = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    updateLinkedExcelUI(`⚡ متزامن تلقائياً مع: ${linkedExcelFileHandle.name} — آخر تحديث تلقائي: ${timeStr}`);
    if (!isSilentAuto) {
      showToast(`تمت مزامنة وتحديث ملف (${linkedExcelFileHandle.name}) بنجاح`);
    }
    return true;
  } catch (err) {
    console.error(err);
    updateLinkedExcelUI(`⚠️ تعذر التحديث التلقائي لملف (${linkedExcelFileHandle.name}) — تأكد أن الملف مغلق في برنامج Excel`);
    if (!isSilentAuto) {
      showToast('تعذر الكتابة في الملف — تأكد أن ملف Excel مغلق على جهازك ثم أعد المحاولة');
    }
    return false;
  } finally {
    isSyncingExcel = false;
    if (pendingExcelSync) {
      pendingExcelSync = false;
      triggerAutoExcelSync();
    }
  }
}

// ربط أزرار التصدير العادية بالمزامنة المباشرة إذا كان الملف مرتبطاً
const baseExportToExcel = exportToExcel;
exportToExcel = async function (filterMode) {
  if (!linkedExcelFileHandle) {
    linkedExcelFileHandle = await loadExcelHandleFromDB();
    updateLinkedExcelUI();
  }
  if (linkedExcelFileHandle) {
    await syncLinkedExcelNow(false);
    return;
  }
  baseExportToExcel(filterMode);
};

const baseExportUnifiedWorkbook = exportUnifiedWorkbook;
exportUnifiedWorkbook = async function () {
  if (!linkedExcelFileHandle) {
    linkedExcelFileHandle = await loadExcelHandleFromDB();
    updateLinkedExcelUI();
  }
  if (linkedExcelFileHandle) {
    await syncLinkedExcelNow(false);
    return;
  }
  baseExportUnifiedWorkbook();
};

const baseExportStatsToExcel = exportStatsToExcel;
exportStatsToExcel = async function () {
  if (!linkedExcelFileHandle) {
    linkedExcelFileHandle = await loadExcelHandleFromDB();
    updateLinkedExcelUI();
  }
  if (linkedExcelFileHandle) {
    await syncLinkedExcelNow(false);
    return;
  }
  baseExportStatsToExcel();
};

document.addEventListener('DOMContentLoaded', async () => {
  linkedExcelFileHandle = await loadExcelHandleFromDB();
  if (linkedExcelFileHandle) {
    const hasPerm = await verifyHandlePermission(linkedExcelFileHandle, true, false);
    if (hasPerm) {
      updateLinkedExcelUI();
    } else {
      updateLinkedExcelUI(`🔗 الملف محفوظ (${linkedExcelFileHandle.name}) — اضغط "مزامنة يدوية الآن" لتفعيل الإذن بعد فتح الصفحة`);
    }
  } else {
    updateLinkedExcelUI();
  }
});


function importFromExcelFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  if (typeof XLSX === 'undefined') {
    showToast('يرجى التأكد من الاتصال بالإنترنت لتحميل مكتبة Excel');
    event.target.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = new Uint8Array(e.target.result);
      const wb = XLSX.read(data, { type: 'array' });
      const importedList = parseExistingRecordsFromWorkbook(wb);

      if (!importedList.length) {
        showToast('لم يتم العثور على معاملات صالحة داخل ملف Excel المختار');
        event.target.value = '';
        return;
      }

      const appMap = new Map();
      records.forEach(r => appMap.set(`${r.type}__${r.number}`, r));

      let restoredCount = 0;
      importedList.forEach(item => {
        const key = `${item.type}__${item.number}`;
        if (!appMap.has(key)) {
          appMap.set(key, item);
          restoredCount++;
        } else {
          appMap.set(key, { ...appMap.get(key), ...item });
        }
      });

      records = Array.from(appMap.values());
      saveRecords();
      currentPage = 1;
      renderAll();
      showToast(`تمت استعادة (${importedList.length}) معاملة من ملف Excel بنجاح (الجديد المضاف: ${restoredCount})`);
      triggerAutoExcelSync();
    } catch (err) {
      console.error(err);
      alert('تعذر قراءة ملف Excel. تأكد أنه ملف صادر من النظام بصيغة .xlsx');
    }
    event.target.value = '';
  };
  reader.readAsArrayBuffer(file);
}
