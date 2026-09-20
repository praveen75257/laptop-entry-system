// ==========================================================
// CPAT LAPTOP GATE - ADMIN DASHBOARD & RECORDS JAVASCRIPT
// ==========================================================

// Dashboard Stats Loader & Poller
function loadDashboardStats() {
  fetch('/api/dashboard/stats')
    .then(r => r.json())
    .then(data => {
      const elTotal = document.getElementById('totalStudents');
      const elInside = document.getElementById('currentlyInside');
      const elEntries = document.getElementById('todayEntries');
      const elExits = document.getElementById('todayExits');
      const elUpdated = document.getElementById('lastUpdatedTime');

      if (elTotal) elTotal.textContent = data.total_students ?? 0;
      if (elInside) elInside.textContent = data.currently_inside ?? 0;
      if (elEntries) elEntries.textContent = data.today_entries ?? 0;
      if (elExits) elExits.textContent = data.today_exits ?? 0;
      if (elUpdated && data.last_updated) elUpdated.textContent = data.last_updated;

      // Dynamically refresh Currently Inside table
      const tbodyInside = document.getElementById('currentlyInsideTable');
      if (tbodyInside && data.inside_list) {
        if (data.inside_list.length === 0) {
          tbodyInside.innerHTML = '<tr><td colspan="4" class="empty-state" style="padding: 2rem;">No students currently inside.</td></tr>';
        } else {
          tbodyInside.innerHTML = data.inside_list.map(s => `
            <tr>
              <td>
                <div style="font-weight: 600; color: var(--text-primary);">${s.student_name_snapshot || ''}</div>
                <code style="font-size: 0.75rem;">${s.registration_number_snapshot || ''}</code>
              </td>
              <td style="color: var(--text-secondary);">${s.department_snapshot || ''}</td>
              <td style="color: var(--text-secondary);">${s.laptop_name_snapshot || ''}</td>
              <td>
                <span class="ts-chip ts-chip-entry">
                  <i class="bi bi-clock" style="font-size: 0.7rem;"></i>
                  ${s.entry_time_fmt || ''}
                </span>
              </td>
            </tr>
          `).join('');
        }
      }

      // Dynamically refresh Recent Activity table
      const tbodyRecent = document.getElementById('recentActivity');
      if (tbodyRecent && data.recent_activity) {
        if (data.recent_activity.length === 0) {
          tbodyRecent.innerHTML = '<tr><td colspan="3" class="empty-state" style="padding: 2rem;">No gate movements yet today.</td></tr>';
        } else {
          tbodyRecent.innerHTML = data.recent_activity.map(r => `
            <tr>
              <td>
                <div style="font-weight: 600; color: var(--text-primary);">${r.student_name_snapshot || ''}</div>
                <code style="font-size: 0.75rem;">${r.registration_number_snapshot || ''}</code>
              </td>
              <td>
                <span class="badge ${r.status === 'INSIDE' ? 'badge-inside' : 'badge-outside'}">
                  ${r.status}
                </span>
              </td>
              <td>
                ${r.status === 'INSIDE'
                  ? `<span class="ts-chip ts-chip-entry">${r.entry_time_fmt || ''}</span>`
                  : `<span class="ts-chip ts-chip-exit">${r.exit_time_fmt || ''}</span>`}
              </td>
            </tr>
          `).join('');
        }
      }

    })
    .catch(err => console.error('Failed to load dashboard stats:', err));
}

// Auto refresh dashboard every 2.5 seconds (2–3s polling specification)
if (document.getElementById('totalStudents')) {
  setInterval(loadDashboardStats, 2500);
}

// ==========================================================
// ENTRY / EXIT RECORDS PAGE (LIVE POLLING)
// ==========================================================
let recordsPollingTimer = null;
let searchDebounceTimer = null;

function setDateFilter(type) {
  const dateInput = document.getElementById('filterDate');
  const btnToday = document.getElementById('btnToday');
  const btnYesterday = document.getElementById('btnYesterday');

  const now = new Date();
  if (type === 'yesterday') {
    now.setDate(now.getDate() - 1);
    if (btnToday) btnToday.classList.remove('active');
    if (btnYesterday) btnYesterday.classList.add('active');
  } else {
    if (btnToday) btnToday.classList.add('active');
    if (btnYesterday) btnYesterday.classList.remove('active');
  }

  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');

  if (dateInput) {
    dateInput.value = `${yyyy}-${mm}-${dd}`;
  }

  applyFilters();
}

function debounceSearch() {
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(applyFilters, 300);
}

function applyFilters() {
  const dateInput = document.getElementById('filterDate');
  const searchInput = document.getElementById('filterSearch');
  const statusSelect = document.getElementById('filterStatus');

  const filters = {};
  if (dateInput && dateInput.value) {
    // format as DD-MM-YYYY
    const p = dateInput.value.split('-');
    if (p.length === 3) {
      filters.date = `${p[2]}-${p[1]}-${p[0]}`;
    }
  }
  if (searchInput && searchInput.value.trim()) {
    filters.search = searchInput.value.trim();
  }
  if (statusSelect && statusSelect.value) {
    filters.status = statusSelect.value;
  }

  loadRecords(filters);
}

function loadRecords(filters = {}) {
  const params = new URLSearchParams(filters);
  fetch(`/api/records?${params.toString()}`)
    .then(r => r.json())
    .then(data => {
      const tbody = document.getElementById('recordsTableBody');
      const timeSpan = document.getElementById('lastUpdatedTime');
      const dateLabel = document.getElementById('currentFilterDateLabel');

      if (timeSpan && data.last_updated) {
        timeSpan.textContent = data.last_updated;
      }
      if (dateLabel && data.date) {
        dateLabel.textContent = `Gate Activity Log for ${data.date}`;
      }

      // Update summary counters
      if (data.summary) {
        const elTot = document.getElementById('statTotal');
        const elIns = document.getElementById('statInside');
        const elOut = document.getElementById('statOut');
        const elEnt = document.getElementById('statEntries');

        if (elTot) elTot.textContent = data.summary.total ?? 0;
        if (elIns) elIns.textContent = data.summary.inside ?? 0;
        if (elOut) elOut.textContent = data.summary.out ?? 0;
        if (elEnt) elEnt.textContent = data.summary.entries ?? 0;
      }

      if (!tbody) return;

      const records = data.records || [];
      if (records.length === 0) {
        tbody.innerHTML = '<tr><td colspan="13" class="text-center py-4 text-secondary">No gate records found matching current filters.</td></tr>';
        return;
      }

      tbody.innerHTML = records.map(r => {
        const isInside = (r.status === 'INSIDE');
        const badgeClass = isInside ? 'badge-inside' : 'badge-outside';
        const shortId = (r.record_id || '').substring(0, 8);

        return `
          <tr>
            <td style="white-space: nowrap; font-size: 0.82rem; color: var(--text-secondary);">${r.date_fmt || ''}</td>
            <td style="white-space: nowrap;">
              <span class="ts-chip ts-chip-entry">${r.entry_time_fmt || ''}</span>
            </td>
            <td style="white-space: nowrap;">
              ${r.exit_time_fmt !== '—'
                ? `<span class="ts-chip ts-chip-exit">${r.exit_time_fmt}</span>`
                : `<span class="ts-chip-null">—</span>`}
            </td>
            <td><span class="badge ${badgeClass}">${r.status || ''}</span></td>
            <td><strong>${r.student_name_snapshot || ''}</strong></td>
            <td><code>${r.registration_number_snapshot || ''}</code></td>
            <td style="color: var(--text-secondary);">${r.department_snapshot || ''}</td>
            <td style="color: var(--text-secondary);">${r.year_snapshot || ''}</td>
            <td style="white-space: nowrap; color: var(--text-secondary);">${r.phone_number_snapshot || ''}</td>
            <td>${r.laptop_name_snapshot || ''}</td>
            <td><small style="color: var(--text-muted);">${r.laptop_model_number_snapshot || ''}</small></td>
            <td><span class="badge badge-info" style="font-size: 0.7rem;">v${r.qr_version || 1}</span></td>
            <td>
              <code title="${r.record_id}" style="cursor: pointer; font-size: 0.75rem;"
                onclick="navigator.clipboard.writeText('${r.record_id}'); showToast('Copied Record ID', 'info');">
                ${shortId}…
              </code>
            </td>
          </tr>
        `;
      }).join('');

    })
    .catch(err => {
      console.error('Failed to load records:', err);
    });
}

function startRecordsLivePolling() {
  if (recordsPollingTimer) clearInterval(recordsPollingTimer);
  recordsPollingTimer = setInterval(applyFilters, 2500);
}

// Helper for rounded rectangles on canvas
function roundRect(ctx, x, y, width, height, radius) {
  if (typeof radius === 'number') {
    radius = { tl: radius, tr: radius, br: radius, bl: radius };
  } else if (Array.isArray(radius)) {
    radius = { tl: radius[0] || 0, tr: radius[1] || 0, br: radius[2] || 0, bl: radius[3] || 0 };
  } else {
    radius = Object.assign({ tl: 0, tr: 0, br: 0, bl: 0 }, radius);
  }
  ctx.beginPath();
  ctx.moveTo(x + radius.tl, y);
  ctx.lineTo(x + width - radius.tr, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius.tr);
  ctx.lineTo(x + width, y + height - radius.br);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius.br, y + height);
  ctx.lineTo(x + radius.bl, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius.bl);
  ctx.lineTo(x, y + radius.tl);
  ctx.quadraticCurveTo(x, y, x + radius.tl, y);
  ctx.closePath();
}

function downloadQR(regNumber) {
  const cardEl = document.getElementById('qrPrintArea');
  const qrImg = document.getElementById('qrImage');

  if (!cardEl || !qrImg) {
    window.location.href = `/api/qr-download/${encodeURIComponent(regNumber)}`;
    return;
  }

  try {
    const studentName = cardEl.dataset.studentName || '';
    const regNo = cardEl.dataset.regNo || regNumber;
    const dept = cardEl.dataset.dept || '';
    const year = cardEl.dataset.year || '';
    const phone = cardEl.dataset.phone || '';
    const laptopName = cardEl.dataset.laptopName || '';
    const laptopModel = cardEl.dataset.laptopModel || '';
    const startDate = cardEl.dataset.startDate || '—';
    const endDate = cardEl.dataset.endDate || '—';

    const canvas = document.createElement('canvas');
    const width = 800;
    const height = 1060;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.textRendering = 'optimizeLegibility';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // 1. White Card Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    // 2. Outer Card Border
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1e293b';
    roundRect(ctx, 15, 15, width - 30, height - 30, 16);
    ctx.stroke();

    // 3. Header Banner
    ctx.save();
    roundRect(ctx, 15, 15, width - 30, 100, [16, 16, 0, 0]);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(15, 115, width - 30, 2);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COLLEGE LAPTOP ACCESS QR', width / 2, 58);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('CPAT Gate • Campus Security & Entry Management System', width / 2, 88);
    ctx.restore();

    // 4. QR Code Section
    const qrSize = 230;
    const qrX = (width - qrSize) / 2;
    const qrY = 135;

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, qrX - 12, qrY - 12, qrSize + 24, qrSize + 24, 12);
    ctx.fill();
    ctx.stroke();

    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

    // 5. Validity Duration Strip
    const valY = qrY + qrSize + 24;
    const valH = 56;
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    roundRect(ctx, 40, valY, width - 80, valH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.font = '12px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('START DATE', 70, valY + 22);
    ctx.fillText('END DATE', 450, valY + 22);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(startDate, 70, valY + 44);
    ctx.fillText(endDate, 450, valY + 44);

    // 6. Student Details Grid Container
    const gridY = valY + valH + 18;
    const gridH = 430;
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    roundRect(ctx, 40, gridY, width - 80, gridH, 12);
    ctx.fill();
    ctx.stroke();

    const fields = [
      { l1: 'STUDENT NAME', v1: studentName, l2: 'REGISTRATION NUMBER', v2: regNo },
      { l1: 'DEPARTMENT', v1: dept, l2: 'YEAR OF STUDY', v2: year },
      { l1: 'PHONE NUMBER', v1: phone, l2: 'LAPTOP BRAND', v2: laptopName },
      { l1: 'LAPTOP MODEL NUMBER', v1: laptopModel, l2: 'SECURITY STATUS', v2: 'ACTIVE / VERIFIED', v2Color: '#16a34a' },
      { l1: 'PASS VALIDITY DURATION', v1: `${startDate}   TO   ${endDate}`, v1Color: '#2563eb', l2: 'ISSUING AUTHORITY', v2: 'CPAT CAMPUS SECURITY' }
    ];

    let rowY = gridY + 36;
    const rowGap = 72;

    fields.forEach((row, idx) => {
      ctx.font = '11px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = '#64748b';
      ctx.fillText(row.l1, 65, rowY);
      ctx.fillText(row.l2, 430, rowY);

      ctx.font = 'bold 15px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = row.v1Color || '#0f172a';
      ctx.fillText(row.v1 || '—', 65, rowY + 20);

      ctx.fillStyle = row.v2Color || '#0f172a';
      ctx.fillText(row.v2 || '—', 430, rowY + 20);

      if (idx < fields.length - 1) {
        ctx.strokeStyle = '#edf2f7';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(65, rowY + 38);
        ctx.lineTo(width - 65, rowY + 38);
        ctx.stroke();
      }

      rowY += rowGap;
    });

    // 7. Footer Note
    ctx.fillStyle = '#64748b';
    ctx.font = '11px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Official CPAT Gate Access Card • Must be presented at college gate security', width / 2, height - 32);

    canvas.toBlob(blob => {
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `CPAT_QR_CARD_${regNo}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        window.location.href = `/api/qr-download/${encodeURIComponent(regNumber)}`;
      }
    }, 'image/png');

  } catch (err) {
    console.error('Canvas card generation error, falling back to backend download:', err);
    window.location.href = `/api/qr-download/${encodeURIComponent(regNumber)}`;
  }
}

function printQR() {
  window.print();
}

// Students Management
function loadStudents(search = '') {
  fetch(`/api/students?search=${encodeURIComponent(search)}`)
    .then(r => r.json())
    .then(data => {
      const tbody = document.getElementById('studentsTableBody');
      const cardsView = document.getElementById('studentsCardsView');
      if (!tbody) return;

      const students = Array.isArray(data) ? data : (data.students || []);

      if (students.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No active students found</td></tr>';
        if (cardsView) cardsView.innerHTML = '<div class="empty-state">No active students found</div>';
        return;
      }

      // Table view
      tbody.innerHTML = students.map(s => {
        const name = s.student_name || s.Student_Name || '';
        const reg = s.registration_number || s.Registration_Number || '';
        const dept = s.department || s.Department || '';
        const yr = s.year || s.Year || '';
        const phone = s.phone_number || s.Phone_Number || '';
        const lapName = s.laptop_name || s.Laptop_Name || '';
        const lapModel = s.laptop_model_number || s.Laptop_Model_Number || '';

        return `
        <tr>
          <td><strong>${name}</strong></td>
          <td><code>${reg}</code></td>
          <td>${dept}</td>
          <td>${yr}</td>
          <td>${phone}</td>
          <td>${lapName} <small style="color:var(--text-secondary);">(${lapModel})</small></td>
          <td class="actions-cell">
            <a href="/admin/generate-qr/${encodeURIComponent(reg)}" class="btn btn-sm btn-primary" title="View & Print QR">QR Code</a>
            <a href="/admin/students/edit/${encodeURIComponent(reg)}" class="btn btn-sm btn-secondary" title="Edit Student">Edit</a>
            <button onclick="deactivateStudent('${encodeURIComponent(reg)}', '${name.replace(/'/g, "\\'")}')" class="btn btn-sm btn-danger" title="Deactivate">Deactivate</button>
          </td>
        </tr>
      `}).join('');

      // Cards view for mobile
      if (cardsView) {
        cardsView.innerHTML = students.map(s => {
          const name = s.student_name || s.Student_Name || '';
          const reg = s.registration_number || s.Registration_Number || '';
          const dept = s.department || s.Department || '';
          const yr = s.year || s.Year || '';
          const phone = s.phone_number || s.Phone_Number || '';
          const lapName = s.laptop_name || s.Laptop_Name || '';
          const lapModel = s.laptop_model_number || s.Laptop_Model_Number || '';

          return `
          <div class="card student-card" style="margin-bottom: 12px;">
            <div class="card-body">
              <h4 style="margin-bottom: 6px; color: var(--accent-blue);">${name}</h4>
              <p style="font-size: 0.9rem; margin-bottom: 4px;"><strong>Reg:</strong> <code>${reg}</code> | ${dept} (${yr})</p>
              <p style="font-size: 0.85rem; margin-bottom: 4px;"><strong>Phone:</strong> ${phone}</p>
              <p style="font-size: 0.85rem; margin-bottom: 12px;"><strong>Laptop:</strong> ${lapName} (${lapModel})</p>
              <div class="card-actions" style="display: flex; gap: 8px;">
                <a href="/admin/generate-qr/${encodeURIComponent(reg)}" class="btn btn-sm btn-primary">QR Code</a>
                <a href="/admin/students/edit/${encodeURIComponent(reg)}" class="btn btn-sm btn-secondary">Edit</a>
                <button onclick="deactivateStudent('${encodeURIComponent(reg)}', '${name.replace(/'/g, "\\'")}')" class="btn btn-sm btn-danger">Deactivate</button>
              </div>
            </div>
          </div>
        `}).join('');
      }
    })
    .catch(err => console.error('Failed to load students:', err));
}

function searchStudents() {
  const searchInput = document.getElementById('searchInput');
  if (searchInput) {
    loadStudents(searchInput.value);
  }
}

function deactivateStudent(regNumber, studentName) {
  if (!confirm(`Are you sure you want to change status for student ${studentName || regNumber}? Historical movement records will be preserved.`)) return;

  fetch(`/admin/students/deactivate/${encodeURIComponent(regNumber)}`, { 
    method: 'POST',
    headers: { 'X-Requested-With': 'XMLHttpRequest' }
  })
    .then(r => r.json())
    .then(data => {
      if (data.success) {
        showToast(data.message || `Student ${regNumber} status changed successfully`, 'success');
        if (typeof loadStudents === 'function') loadStudents();
        else window.location.reload();
      } else {
        showToast(data.error || 'Failed to update student status', 'error');
      }
    })
    .catch(err => showToast('Network error updating student status', 'error'));
}

// ==========================================================
// TOAST NOTIFICATIONS
// ==========================================================
function showToast(message, type = 'info') {
  let toastContainer = document.getElementById('toastContainer');
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.id = 'toastContainer';
    toastContainer.style.cssText = 'position: fixed; top: 20px; right: 20px; z-index: 9999; display: flex; flex-direction: column; gap: 10px;';
    document.body.appendChild(toastContainer);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.style.cssText = `
    padding: 12px 20px; border-radius: 8px; font-weight: 500; font-size: 0.9rem;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3); color: #ffffff; min-width: 250px;
    background: ${type === 'success' ? '#22c55e' : type === 'error' || type === 'danger' ? '#ef4444' : '#3b82f6'};
    opacity: 0; transform: translateY(-10px); transition: all 0.3s ease;
  `;
  toast.textContent = message;
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '1';
    toast.style.transform = 'translateY(0)';
  }, 10);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-10px)';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}
