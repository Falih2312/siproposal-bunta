// ============================================================================
// SiProposal - Kecamatan Bunta (Smart Government Edition)
// Develop by Djamaludin Musa, SKM
// ============================================================================

const SUPABASE_URL = 'https://rfebdkrrhacszynsjsjn.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_e9CPC-fdfJQpLFO3ZKvE7w_Idr7eWu_';

let supabaseClient = null;
try {
  if (window.supabase && typeof window.supabase.createClient === 'function') {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
} catch (err) {
  console.error('Gagal menginisialisasi Supabase:', err);
}

// ============================================================================
// STATE NAVIGASI 1-LANGKAH (ANTI-CLOSE BROWSER)
// ============================================================================
const navigationStack = ['home'];
let currentView = 'home';
let isAdminLoggedIn = sessionStorage.getItem('siproposal_admin_logged_in') === 'true';
let cachedProposals = [];
let currentTrackedProposal = null;
let statusChartInstance = null;
let sectionChartInstance = null;

function initNavigationHistory() {
  window.history.replaceState({ view: 'home', step: 0 }, '', '#home');
  window.history.pushState({ view: 'home', step: 1 }, '', '#home');

  window.addEventListener('popstate', () => {
    const openModal = document.querySelector('#successModal:not(.hidden), #adminEditModal:not(.hidden), #applicantEditModal:not(.hidden)');
    if (openModal) {
      openModal.classList.add('hidden');
      window.history.pushState({ view: currentView, step: navigationStack.length }, '', `#${currentView}`);
      return;
    }

    if (navigationStack.length > 1) {
      navigationStack.pop();
      const previousView = navigationStack[navigationStack.length - 1] || 'home';
      renderView(previousView);
      if (navigationStack.length === 1) {
        window.history.pushState({ view: 'home', step: 1 }, '', '#home');
      }
    } else {
      renderView('home');
      window.history.pushState({ view: 'home', step: 1 }, '', '#home');
    }
  });
}

function navigateTo(targetView, pushHistory = true) {
  if (targetView === 'admin-dashboard' && !isAdminLoggedIn) {
    targetView = 'admin-login';
  }
  if (targetView === currentView) return;

  if (pushHistory) {
    navigationStack.push(targetView);
    window.history.pushState({ view: targetView, step: navigationStack.length }, '', `#${targetView}`);
  }
  renderView(targetView);
}

function goBackOneStep() {
  const openModal = document.querySelector('#successModal:not(.hidden), #adminEditModal:not(.hidden), #applicantEditModal:not(.hidden)');
  if (openModal) {
    openModal.classList.add('hidden');
    return;
  }

  if (navigationStack.length > 1) {
    navigationStack.pop();
    const prevView = navigationStack[navigationStack.length - 1] || 'home';
    renderView(prevView);
  } else {
    renderView('home');
  }
}

function exitSubmenuToHome() {
  navigationStack.length = 0;
  navigationStack.push('home');
  window.history.pushState({ view: 'home', step: 1 }, '', '#home');
  renderView('home');
}

function renderView(viewName) {
  currentView = viewName;

  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.add('hidden');
  });

  const targetEl = document.getElementById(`view-${viewName}`);
  if (targetEl) {
    targetEl.classList.remove('hidden');
  }

  const btnNavBack = document.getElementById('btnNavBack');
  if (btnNavBack) {
    btnNavBack.classList.toggle('hidden', viewName === 'home');
  }

  updateHeaderAdminButton();

  if (viewName === 'admin-dashboard' && isAdminLoggedIn) {
    loadAdminProposals();
  }
}

function updateHeaderAdminButton() {
  const label = document.getElementById('headerAdminLabel');
  if (label) {
    label.textContent = isAdminLoggedIn ? 'Panel Admin' : 'Login Admin';
  }
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.add('hidden');
}

// ============================================================================
// FITUR LIHAT KETIKAN PASSWORD PADA LOGIN ADMIN
// ============================================================================
function toggleAdminPasswordVisibility(forceState) {
  const pwdInput = document.getElementById('adminPassword');
  const eyeOpen = document.getElementById('iconEyeOpen');
  const eyeClosed = document.getElementById('iconEyeClosed');
  const chkShow = document.getElementById('chkShowPassword');
  const hint = document.getElementById('passwordVisibilityHint');

  if (!pwdInput) return;

  const shouldShow = typeof forceState === 'boolean'
    ? forceState
    : pwdInput.type === 'password';

  pwdInput.type = shouldShow ? 'text' : 'password';

  if (eyeOpen && eyeClosed) {
    eyeOpen.classList.toggle('hidden', shouldShow);
    eyeClosed.classList.toggle('hidden', !shouldShow);
  }
  if (chkShow) {
    chkShow.checked = shouldShow;
  }
  if (hint) {
    hint.textContent = shouldShow ? 'Terlihat' : 'Tersamar';
    hint.className = shouldShow
      ? 'text-[11px] font-bold text-sky-700'
      : 'text-[11px] font-medium text-slate-400';
  }
}

// ============================================================================
// HELPER NORMALISASI DATA LAMA & BARU SERTA RIWAYAT AUDIT (AUDIT TRAIL)
// ============================================================================
function normalizeProposal(raw) {
  const code = raw.tracking_code || raw.id || '';
  const applicant = raw.applicant_name || raw.ketua || raw.nama_pengusul || '-';
  const org = raw.organization_name || raw.nama_pengusul || '-';
  const phone = raw.applicant_phone || raw.kontak || '-';
  const village = raw.village_name || raw.wilayah || raw.lokasi || '-';
  const title = raw.proposal_title || raw.judul || '-';
  const section = raw.review_section || raw.seksi_tujuan || 'Seksi Pemerintahan';
  const mechanism = raw.execution_mechanism || raw.mekanisme || '-';
  const budget = Number(raw.budget_amount || String(raw.anggaran || '0').replace(/[^0-9]/g, '') || 0);
  const status = raw.status || 'Menunggu Verifikasi';
  const notes = raw.admin_notes || raw.catatan_verifikator || '-';
  const createdAt = raw.created_at || raw.tanggal || new Date().toISOString();
  const updatedAt = raw.updated_at || createdAt;
  const nomorSurat = raw.nomor_surat || '-';
  const jenisPengusul = raw.jenis_pengusul || '-';

  // Resolusi URL PDF baik dari pdf_url maupun kolom lampiran lama
  let pdfUrl = raw.pdf_url || '';
  if (!pdfUrl && raw.lampiran) {
    const lamp = String(raw.lampiran).trim();
    if (lamp.startsWith('http://') || lamp.startsWith('https://')) {
      pdfUrl = lamp;
    } else if (lamp.endsWith('.pdf')) {
      pdfUrl = `${SUPABASE_URL}/storage/v1/object/public/proposal-files/${encodeURIComponent(lamp)}`;
    }
  }

  // Parsing riwayat audit perubahan
  let historyList = [];
  if (Array.isArray(raw.history_log)) {
    historyList = raw.history_log;
  } else if (typeof raw.history_log === 'string' && raw.history_log.trim().startsWith('[')) {
    try {
      historyList = JSON.parse(raw.history_log);
    } catch (_) {
      historyList = [];
    }
  }

  if (historyList.length === 0) {
    historyList.push({
      timestamp: createdAt,
      actor: 'Pengusul',
      action: 'Pengajuan Awal Diterima',
      note: `Registrasi kode ${code} (${title})`
    });
    if (updatedAt && updatedAt !== createdAt) {
      historyList.push({
        timestamp: updatedAt,
        actor: 'Sistem / Admin',
        action: `Status: ${status}`,
        note: notes
      });
    }
  }

  return {
    raw,
    id: raw.id,
    tracking_code: code,
    nomor_surat: nomorSurat,
    jenis_pengusul: jenisPengusul,
    applicant_name: applicant,
    organization_name: org,
    applicant_phone: phone,
    village_name: village,
    proposal_title: title,
    review_section: section,
    execution_mechanism: mechanism,
    budget_amount: budget,
    status,
    admin_notes: notes,
    pdf_url: pdfUrl,
    created_at: createdAt,
    updated_at: updatedAt,
    history_log: historyList
  };
}

function formatDateTimeWITA(isoString) {
  if (!isoString) return '-';
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return String(isoString);
    return dt.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Makassar'
    }) + ' WITA';
  } catch (_) {
    return String(isoString);
  }
}

function formatRupiah(num) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
}

function renderHistoryTimelineHtml(historyList) {
  if (!historyList || historyList.length === 0) {
    return '<p class="text-xs text-slate-400">Belum ada catatan riwayat.</p>';
  }
  return historyList.slice().reverse().map((entry) => {
    const isApplicant = (entry.actor || '').toLowerCase().includes('pengusul');
    const badgeStyle = isApplicant
      ? 'bg-sky-100 text-sky-800 border-sky-200'
      : 'bg-amber-100 text-amber-900 border-amber-200';
    return `
      <div class="p-2.5 rounded-lg bg-white border border-slate-200 flex flex-col gap-1">
        <div class="flex flex-wrap items-center justify-between gap-1">
          <span class="px-2 py-0.5 rounded text-[10px] font-bold border ${badgeStyle}">${escapeHtml(entry.actor || 'Sistem')} • ${escapeHtml(entry.action || 'Pembaruan')}</span>
          <span class="text-[10px] font-mono text-slate-500">${escapeHtml(formatDateTimeWITA(entry.timestamp))}</span>
        </div>
        <p class="text-xs text-slate-700">${escapeHtml(entry.note || '-')}</p>
      </div>
    `;
  }).join('');
}

// ============================================================================
// GENERATOR KODE LACAK PRIVAT 3 KARAKTER (2 HURUF KECIL + 1 ANGKA)
// ============================================================================
function generateTrackingCode() {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const digits = '0123456789';
  const l1 = letters[Math.floor(Math.random() * letters.length)];
  const l2 = letters[Math.floor(Math.random() * letters.length)];
  const d1 = digits[Math.floor(Math.random() * digits.length)];
  return `${l1}${l2}${d1}`;
}

async function uploadPdfToStorage(trackingCode, file) {
  const safeFileName = `${trackingCode}_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const { data: uploadData, error: uploadError } = await supabaseClient.storage
    .from('proposal-files')
    .upload(safeFileName, file, { contentType: 'application/pdf', upsert: false });

  if (uploadError) {
    throw new Error(`Gagal mengunggah PDF ke Storage: ${uploadError.message}`);
  }
  const { data: publicUrlData } = supabaseClient.storage
    .from('proposal-files')
    .getPublicUrl(uploadData.path || safeFileName);
  return publicUrlData?.publicUrl || '';
}

// ============================================================================
// PENGAJUAN PROPOSAL BARU
// ============================================================================
document.getElementById('proposalForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!supabaseClient) {
    alert('Koneksi database belum siap. Pastikan proyek Supabase aktif.');
    return;
  }

  const btn = document.getElementById('btnSubmitProposal');
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Mengunggah & Menyimpan...';

  try {
    const fileInput = document.getElementById('proposalPdf');
    const file = fileInput?.files?.[0];
    if (!file) throw new Error('Silakan pilih file PDF proposal terlebih dahulu.');
    if (file.type !== 'application/pdf') throw new Error('Format file wajib PDF.');
    if (file.size > 10 * 1024 * 1024) throw new Error('Ukuran file PDF maksimal 10MB.');

    const trackingCode = generateTrackingCode();
    const pdfUrl = await uploadPdfToStorage(trackingCode, file);
    const nowIso = new Date().toISOString();

    const initialHistory = [
      {
        timestamp: nowIso,
        actor: 'Pengusul',
        action: 'Pengajuan Proposal Baru',
        note: `Berkas diajukan oleh ${document.getElementById('applicantName').value.trim()} (${document.getElementById('organizationName').value.trim()})`
      }
    ];

    const payload = {
      id: trackingCode,
      tracking_code: trackingCode,
      nomor_surat: document.getElementById('nomorSurat').value.trim(),
      tanggal: nowIso.slice(0, 10),
      jenis_pengusul: document.getElementById('jenisPengusul').value,
      nama_pengusul: document.getElementById('organizationName').value.trim(),
      ketua: document.getElementById('applicantName').value.trim(),
      kontak: document.getElementById('applicantPhone').value.trim(),
      wilayah: document.getElementById('villageName').value.trim(),
      judul: document.getElementById('proposalTitle').value.trim(),
      seksi_tujuan: document.getElementById('reviewSection').value,
      mekanisme: document.getElementById('executionMechanism').value,
      anggaran: String(document.getElementById('budgetAmount').value || 0),
      lampiran: pdfUrl,
      applicant_name: document.getElementById('applicantName').value.trim(),
      applicant_phone: document.getElementById('applicantPhone').value.trim(),
      village_name: document.getElementById('villageName').value.trim(),
      organization_name: document.getElementById('organizationName').value.trim(),
      proposal_title: document.getElementById('proposalTitle').value.trim(),
      review_section: document.getElementById('reviewSection').value,
      execution_mechanism: document.getElementById('executionMechanism').value,
      budget_amount: Number(document.getElementById('budgetAmount').value || 0),
      pdf_url: pdfUrl,
      status: 'Menunggu Verifikasi',
      admin_notes: 'Proposal diterima sistem dan menunggu verifikasi awal.',
      created_at: nowIso,
      updated_at: nowIso,
      history_log: initialHistory
    };

    // Simpan ke Supabase (fallback jika kolom history_log belum ditambahkan di DB)
    let { error: insertError } = await supabaseClient.from('proposals').insert([payload]);
    if (insertError && String(insertError.message || '').includes('history_log')) {
      const { history_log, ...payloadWithoutHistory } = payload;
      const retry = await supabaseClient.from('proposals').insert([payloadWithoutHistory]);
      insertError = retry.error;
    }
    if (insertError) throw insertError;

    const normalizedSaved = normalizeProposal(payload);
    document.getElementById('proposalForm').reset();
    document.getElementById('generatedCodeDisplay').textContent = trackingCode;

    const btnPrintSuccess = document.getElementById('btnPrintFromSuccess');
    if (btnPrintSuccess) {
      btnPrintSuccess.onclick = () => printProposalDocument(normalizedSaved, 'TANDA TERIMA PENGAJUAN PROPOSAL');
    }

    document.getElementById('successModal').classList.remove('hidden');
  } catch (err) {
    alert(`Gagal mengirim proposal: ${err.message || err}`);
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
});

// ============================================================================
// PELACAKAN, EDIT/PERBAIKAN & CETAK BUKTI PROPOSAL (HALAMAN PENGUSUL)
// ============================================================================
document.getElementById('trackForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = document.getElementById('trackingCodeInput').value.trim();
  await fetchAndRenderTrackedProposal(code);
});

async function fetchAndRenderTrackedProposal(code) {
  const container = document.getElementById('trackResultContainer');
  const btn = document.getElementById('btnSearchTrack');
  if (!code) return;

  btn.disabled = true;
  btn.textContent = 'Memuat...';

  try {
    // Cari baik berdasarkan tracking_code maupun kolom id lama
    const { data, error } = await supabaseClient
      .from('proposals')
      .select('*')
      .or(`tracking_code.eq.${code},tracking_code.eq.${code.toLowerCase()},id.eq.${code},id.eq.${code.toLowerCase()}`)
      .limit(1)
      .maybeSingle();

    if (error) throw error;

    container.classList.remove('hidden');
    if (!data) {
      currentTrackedProposal = null;
      container.innerHTML = `<div class="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">Proposal dengan kode <span class="font-mono font-bold">${escapeHtml(code)}</span> tidak ditemukan. Periksa kembali kode registrasi Anda.</div>`;
      return;
    }

    const item = normalizeProposal(data);
    currentTrackedProposal = item;
    const badgeColor = getStatusBadgeClass(item.status);
    const isFinalLocked = item.status === 'Disetujui / Direkomendasikan' || item.status === 'Ditolak';

    const editActionHtml = isFinalLocked
      ? `<span class="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-600 text-xs font-bold">Status Final (Terkunci)</span>`
      : `<button type="button" onclick="openApplicantEditModal()" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shadow-2xs transition">
           <span>Edit / Perbaiki Proposal</span>
         </button>`;

    const pdfActionHtml = item.pdf_url
      ? `<a href="${escapeHtml(item.pdf_url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold transition">
           <span>Lihat PDF Unggahan</span>
         </a>`
      : `<span class="px-3 py-2 rounded-xl bg-slate-100 text-slate-400 text-xs font-semibold">PDF Belum Tersedia</span>`;

    container.innerHTML = `
      <div class="p-5 sm:p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <span class="text-[11px] font-bold uppercase text-slate-400">Kode Registrasi Privat</span>
            <div class="font-mono text-xl font-extrabold text-sky-900">${escapeHtml(item.tracking_code)}</div>
          </div>
          <span class="px-3.5 py-1 rounded-full text-xs font-bold ${badgeColor}">${escapeHtml(item.status)}</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><span class="text-slate-500 block">Nomor Surat:</span><strong class="text-slate-900">${escapeHtml(item.nomor_surat)}</strong></div>
          <div><span class="text-slate-500 block">Estimasi Anggaran:</span><strong class="text-slate-900">${escapeHtml(formatRupiah(item.budget_amount))}</strong></div>
          <div class="sm:col-span-2"><span class="text-slate-500 block">Judul Proposal:</span><strong class="text-slate-900 text-sm">${escapeHtml(item.proposal_title)}</strong></div>
          <div><span class="text-slate-500 block">Pemohon / Lembaga:</span><strong class="text-slate-900">${escapeHtml(item.applicant_name)} (${escapeHtml(item.organization_name)})</strong></div>
          <div><span class="text-slate-500 block">Desa / Kelurahan:</span><strong class="text-slate-900">${escapeHtml(item.village_name)}</strong></div>
          <div><span class="text-slate-500 block">Seksi Penelaah:</span><strong class="text-slate-900">${escapeHtml(item.review_section)}</strong></div>
          <div><span class="text-slate-500 block">Mekanisme Pelaksanaan:</span><strong class="text-slate-900">${escapeHtml(item.execution_mechanism)}</strong></div>
        </div>

        <div class="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs">
          <span class="font-bold text-amber-900 block mb-1">Catatan Verifikator / Disposisi Kecamatan:</span>
          <p class="text-slate-800">${escapeHtml(item.admin_notes || '-')}</p>
        </div>

        <!-- Tombol Aksi Pengusul: Edit/Perbaiki, Cetak Bukti, Lihat PDF -->
        <div class="flex flex-wrap items-center gap-2 pt-1">
          ${editActionHtml}
          <button type="button" onclick="printCurrentTrackedProposal()" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-sky-950 text-xs font-bold shadow-2xs transition">
            <span>Cetak Tanda Terima / Bukti</span>
          </button>
          ${pdfActionHtml}
        </div>

        <!-- Riwayat Audit Perubahan & Perbaikan -->
        <div class="pt-3 border-t border-slate-200 space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-extrabold text-slate-800">Riwayat Audit Pengajuan &amp; Perbaikan</span>
            <span class="text-[11px] text-slate-500">Terakhir diubah: ${escapeHtml(formatDateTimeWITA(item.updated_at))}</span>
          </div>
          <div class="space-y-2">
            ${renderHistoryTimelineHtml(item.history_log)}
          </div>
        </div>
      </div>
    `;
  } catch (err) {
    container.classList.remove('hidden');
    container.innerHTML = `<div class="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">Terjadi kendala koneksi: ${escapeHtml(err.message)}</div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Buka Data Proposal';
  }
}

function openApplicantEditModal() {
  if (!currentTrackedProposal) return;
  const item = currentTrackedProposal;

  document.getElementById('appEditCode').value = item.tracking_code;
  document.getElementById('applicantEditSubtitle').textContent = `Kode Registrasi: ${item.tracking_code} • Status saat ini: ${item.status}`;
  document.getElementById('appEditNomorSurat').value = item.nomor_surat === '-' ? '' : item.nomor_surat;
  document.getElementById('appEditPhone').value = item.applicant_phone === '-' ? '' : item.applicant_phone;
  document.getElementById('appEditName').value = item.applicant_name === '-' ? '' : item.applicant_name;
  document.getElementById('appEditOrg').value = item.organization_name === '-' ? '' : item.organization_name;
  document.getElementById('appEditVillage').value = item.village_name === '-' ? '' : item.village_name;
  document.getElementById('appEditBudget').value = item.budget_amount || 0;
  document.getElementById('appEditTitle').value = item.proposal_title === '-' ? '' : item.proposal_title;
  document.getElementById('appEditSection').value = item.review_section;
  document.getElementById('appEditMechanism').value = item.execution_mechanism;
  document.getElementById('appEditSummary').value = '';
  document.getElementById('appEditPdf').value = '';

  document.getElementById('applicantEditModal').classList.remove('hidden');
}

document.getElementById('applicantEditForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentTrackedProposal || !supabaseClient) return;

  const btn = document.getElementById('btnSaveApplicantEdit');
  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Menyimpan Perbaikan...';

  try {
    const item = currentTrackedProposal;
    const nowIso = new Date().toISOString();
    let pdfUrl = item.pdf_url;

    const fileInput = document.getElementById('appEditPdf');
    const newFile = fileInput?.files?.[0];
    if (newFile) {
      if (newFile.type !== 'application/pdf') throw new Error('File revisi wajib berformat PDF.');
      if (newFile.size > 10 * 1024 * 1024) throw new Error('Ukuran file PDF maksimal 10MB.');
      pdfUrl = await uploadPdfToStorage(item.tracking_code, newFile);
    }

    const summaryNote = document.getElementById('appEditSummary').value.trim();
    const updatedHistory = [
      ...item.history_log,
      {
        timestamp: nowIso,
        actor: 'Pengusul',
        action: newFile ? 'Perbaikan Data & Unggah Revisi PDF' : 'Perbaikan / Edit Data Proposal',
        note: summaryNote
      }
    ];

    const newStatus = item.status === 'Perlu Perbaikan Berkas' ? 'Menunggu Verifikasi' : item.status;

    const updatePayload = {
      nomor_surat: document.getElementById('appEditNomorSurat').value.trim(),
      ketua: document.getElementById('appEditName').value.trim(),
      nama_pengusul: document.getElementById('appEditOrg').value.trim(),
      kontak: document.getElementById('appEditPhone').value.trim(),
      wilayah: document.getElementById('appEditVillage').value.trim(),
      judul: document.getElementById('appEditTitle').value.trim(),
      seksi_tujuan: document.getElementById('appEditSection').value,
      mekanisme: document.getElementById('appEditMechanism').value,
      anggaran: String(document.getElementById('appEditBudget').value || 0),
      lampiran: pdfUrl,
      applicant_name: document.getElementById('appEditName').value.trim(),
      organization_name: document.getElementById('appEditOrg').value.trim(),
      applicant_phone: document.getElementById('appEditPhone').value.trim(),
      village_name: document.getElementById('appEditVillage').value.trim(),
      proposal_title: document.getElementById('appEditTitle').value.trim(),
      review_section: document.getElementById('appEditSection').value,
      execution_mechanism: document.getElementById('appEditMechanism').value,
      budget_amount: Number(document.getElementById('appEditBudget').value || 0),
      pdf_url: pdfUrl,
      status: newStatus,
      updated_at: nowIso,
      history_log: updatedHistory
    };

    let { error } = await supabaseClient
      .from('proposals')
      .update(updatePayload)
      .eq('id', item.id);

    if (error && String(error.message || '').includes('history_log')) {
      const { history_log, ...fallbackPayload } = updatePayload;
      const retry = await supabaseClient.from('proposals').update(fallbackPayload).eq('id', item.id);
      error = retry.error;
    }
    if (error) throw error;

    closeModal('applicantEditModal');
    await fetchAndRenderTrackedProposal(item.tracking_code);
  } catch (err) {
    alert(`Gagal menyimpan perbaikan: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = origText;
  }
});

function printCurrentTrackedProposal() {
  if (!currentTrackedProposal) return;
  printProposalDocument(currentTrackedProposal, 'TANDA TERIMA & RIWAYAT PENGAJUAN PROPOSAL');
}

// ============================================================================
// LOGIN & DASHBOARD ADMIN
// ============================================================================
document.getElementById('adminLoginForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('adminUsername').value.trim();
  const password = document.getElementById('adminPassword').value;
  const errBox = document.getElementById('adminLoginError');
  const btn = document.getElementById('btnSubmitAdminLogin');

  errBox.classList.add('hidden');
  btn.disabled = true;
  btn.textContent = 'Memverifikasi...';

  try {
    let authenticated = false;

    if (supabaseClient) {
      const { data: dbAdmin, error: dbErr } = await supabaseClient
        .from('admin_accounts')
        .select('username, password')
        .eq('username', username)
        .maybeSingle();

      if (!dbErr && dbAdmin && dbAdmin.password === password) {
        authenticated = true;
      }
    }

    if (!authenticated && username === 'adminbunta' && password === 'Bunta2026!') {
      authenticated = true;
    }

    if (!authenticated) {
      throw new Error('Username atau password admin tidak sesuai.');
    }

    isAdminLoggedIn = true;
    sessionStorage.setItem('siproposal_admin_logged_in', 'true');
    document.getElementById('adminLoginForm').reset();
    toggleAdminPasswordVisibility(false);
    navigateTo('admin-dashboard');
  } catch (err) {
    errBox.textContent = err.message || 'Gagal login admin.';
    errBox.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Masuk Admin';
  }
});

function logoutAdmin() {
  isAdminLoggedIn = false;
  sessionStorage.removeItem('siproposal_admin_logged_in');
  exitSubmenuToHome();
}

async function loadAdminProposals() {
  const container = document.getElementById('adminProposalsContainer');
  if (!supabaseClient) {
    container.innerHTML = `<p class="text-xs text-rose-600 text-center py-6">Supabase belum terhubung.</p>`;
    return;
  }

  container.innerHTML = `<p class="text-xs text-slate-500 text-center py-6">Memuat daftar &amp; grafik monitoring proposal...</p>`;

  try {
    const { data, error } = await supabaseClient
      .from('proposals')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    cachedProposals = (data || []).map(normalizeProposal);
    updateAdminStatsAndCharts();
    renderAdminTable();
  } catch (err) {
    container.innerHTML = `<p class="text-xs text-rose-600 text-center py-6">Gagal memuat data: ${escapeHtml(err.message)}</p>`;
  }
}

// ============================================================================
// STATISTIK & GRAFIK MONITORING (KHUSUS PANEL ADMIN)
// ============================================================================
function updateAdminStatsAndCharts() {
  const total = cachedProposals.length;
  let pending = 0;
  let review = 0;
  let revision = 0;
  let approved = 0;
  let rejected = 0;
  let totalBudget = 0;

  const sectionCounts = {
    'Seksi Pemerintahan': 0,
    'Seksi PMD': 0,
    'Seksi Pembangunan': 0,
    'Seksi PIP': 0,
    'Seksi Trantib': 0
  };

  cachedProposals.forEach((p) => {
    totalBudget += Number(p.budget_amount || 0);
    if (p.status === 'Menunggu Verifikasi') pending++;
    else if (p.status === 'Sedang Ditelaah Seksi') review++;
    else if (p.status === 'Perlu Perbaikan Berkas') revision++;
    else if (p.status === 'Disetujui / Direkomendasikan') approved++;
    else if (p.status === 'Ditolak') rejected++;
    else pending++;

    const sec = (p.review_section || '').toLowerCase();
    if (sec.includes('pemerintahan')) sectionCounts['Seksi Pemerintahan']++;
    else if (sec.includes('pmd') || sec.includes('pemberdayaan')) sectionCounts['Seksi PMD']++;
    else if (sec.includes('pembangunan')) sectionCounts['Seksi Pembangunan']++;
    else if (sec.includes('pip') || sec.includes('informasi')) sectionCounts['Seksi PIP']++;
    else if (sec.includes('ketentraman') || sec.includes('trantib')) sectionCounts['Seksi Trantib']++;
  });

  document.getElementById('statTotal').textContent = total;
  document.getElementById('statPending').textContent = pending;
  document.getElementById('statReview').textContent = review;
  document.getElementById('statRevision').textContent = revision;
  document.getElementById('statApproved').textContent = approved;
  document.getElementById('statBudget').textContent = formatRupiah(totalBudget);

  if (typeof window.Chart === 'undefined') return;

  const statusCtx = document.getElementById('adminStatusChart')?.getContext('2d');
  if (statusCtx) {
    if (statusChartInstance) statusChartInstance.destroy();
    statusChartInstance = new Chart(statusCtx, {
      type: 'doughnut',
      data: {
        labels: ['Menunggu', 'Ditelaah', 'Perlu Perbaikan', 'Disetujui', 'Ditolak'],
        datasets: [{
          data: [pending, review, revision, approved, rejected],
          backgroundColor: ['#94a3b8', '#0284c7', '#f59e0b', '#10b981', '#f43f5e'],
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'right', labels: { boxWidth: 12, font: { size: 11 } } }
        }
      }
    });
  }

  const sectionCtx = document.getElementById('adminSectionChart')?.getContext('2d');
  if (sectionCtx) {
    if (sectionChartInstance) sectionChartInstance.destroy();
    sectionChartInstance = new Chart(sectionCtx, {
      type: 'bar',
      data: {
        labels: Object.keys(sectionCounts),
        datasets: [{
          label: 'Jumlah Proposal',
          data: Object.values(sectionCounts),
          backgroundColor: '#0369a1',
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, ticks: { stepSize: 1, font: { size: 11 } } },
          x: { ticks: { font: { size: 10 } } }
        }
      }
    });
  }
}

function renderAdminTable() {
  const container = document.getElementById('adminProposalsContainer');
  const keyword = (document.getElementById('adminSearchInput')?.value || '').toLowerCase();
  const statusFilter = document.getElementById('adminFilterStatus')?.value || 'ALL';

  const filtered = cachedProposals.filter((item) => {
    const matchStatus = statusFilter === 'ALL' || item.status === statusFilter;
    const matchQuery =
      !keyword ||
      (item.tracking_code || '').toLowerCase().includes(keyword) ||
      (item.nomor_surat || '').toLowerCase().includes(keyword) ||
      (item.applicant_name || '').toLowerCase().includes(keyword) ||
      (item.organization_name || '').toLowerCase().includes(keyword) ||
      (item.village_name || '').toLowerCase().includes(keyword) ||
      (item.proposal_title || '').toLowerCase().includes(keyword);
    return matchStatus && matchQuery;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<p class="text-xs text-slate-500 text-center py-8">Tidak ada data proposal yang sesuai filter.</p>`;
    return;
  }

  container.innerHTML = filtered.map((item) => {
    const badgeClass = getStatusBadgeClass(item.status);
    const pdfLinkHtml = item.pdf_url
      ? `<a href="${escapeHtml(item.pdf_url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-bold text-[11px]">Lihat PDF</a>`
      : `<span class="px-2 py-1 rounded bg-slate-100 text-[11px] text-slate-400">Tanpa PDF</span>`;

    return `
      <div class="p-4 rounded-xl border border-slate-200 bg-white hover:border-sky-300 transition flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-slate-800 text-white">${escapeHtml(item.tracking_code)}</span>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badgeClass}">${escapeHtml(item.status)}</span>
            <span class="text-[11px] font-semibold text-slate-500">${escapeHtml(item.village_name)}</span>
            <span class="text-[11px] font-bold text-indigo-700">${escapeHtml(formatRupiah(item.budget_amount))}</span>
          </div>
          <h4 class="font-bold text-sm text-slate-900">${escapeHtml(item.proposal_title)}</h4>
          <p class="text-xs text-slate-600">No. Surat: <strong>${escapeHtml(item.nomor_surat)}</strong> • Pemohon: <strong>${escapeHtml(item.applicant_name)}</strong> (${escapeHtml(item.organization_name)}) • ${escapeHtml(item.review_section)}</p>
          <p class="text-[11px] text-slate-400">Masuk: ${escapeHtml(formatDateTimeWITA(item.created_at))} • Update terakhir: ${escapeHtml(formatDateTimeWITA(item.updated_at))}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          ${pdfLinkHtml}
          <button type="button" onclick="printProposalById('${escapeHtml(String(item.id))}')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition">
            Cetak Disposisi
          </button>
          <button type="button" onclick="openAdminEditModal('${escapeHtml(String(item.id))}')" class="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-sky-950 font-bold text-xs transition">
            Telaah / Update
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function openAdminEditModal(proposalId) {
  const item = cachedProposals.find((p) => String(p.id) === String(proposalId));
  if (!item) return;

  document.getElementById('editProposalId').value = item.id;
  document.getElementById('editModalSubtitle').textContent = `Kode: ${item.tracking_code} — ${item.proposal_title}`;
  document.getElementById('editStatus').value = item.status || 'Menunggu Verifikasi';
  document.getElementById('editReviewSection').value = item.review_section || 'Seksi Pemerintahan';
  document.getElementById('editAdminNotes').value = item.admin_notes || '';
  document.getElementById('adminModalHistoryList').innerHTML = renderHistoryTimelineHtml(item.history_log);

  const btnPrintModal = document.getElementById('btnPrintFromAdminModal');
  if (btnPrintModal) {
    btnPrintModal.onclick = () => printProposalDocument(item, 'LEMBAR DISPOSISI & TELAAH PROPOSAL');
  }

  document.getElementById('adminEditModal').classList.remove('hidden');
}

document.getElementById('adminUpdateForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('editProposalId').value;
  const status = document.getElementById('editStatus').value;
  const reviewSection = document.getElementById('editReviewSection').value;
  const adminNotes = document.getElementById('editAdminNotes').value.trim();
  const btn = document.getElementById('btnSaveAdminUpdate');

  const existingItem = cachedProposals.find((p) => String(p.id) === String(id));
  if (!existingItem) return;

  btn.disabled = true;
  btn.textContent = 'Menyimpan...';

  try {
    const nowIso = new Date().toISOString();
    const updatedHistory = [
      ...existingItem.history_log,
      {
        timestamp: nowIso,
        actor: 'Admin Kecamatan',
        action: `Status diubah ke: ${status}`,
        note: `${reviewSection} — ${adminNotes || 'Tidak ada catatan tambahan'}`
      }
    ];

    const payload = {
      status,
      review_section: reviewSection,
      seksi_tujuan: reviewSection,
      admin_notes: adminNotes,
      catatan_verifikator: adminNotes,
      updated_at: nowIso,
      history_log: updatedHistory
    };

    let { error } = await supabaseClient.from('proposals').update(payload).eq('id', id);
    if (error && String(error.message || '').includes('history_log')) {
      const { history_log, ...fallbackPayload } = payload;
      const retry = await supabaseClient.from('proposals').update(fallbackPayload).eq('id', id);
      error = retry.error;
    }
    if (error) throw error;

    closeModal('adminEditModal');
    await loadAdminProposals();
  } catch (err) {
    alert(`Gagal menyimpan perubahan: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Perubahan';
  }
});

// ============================================================================
// EKSPOR & IMPOR CSV (EXCEL COMPATIBLE)
// ============================================================================
function exportProposalsCSV() {
  if (!cachedProposals || cachedProposals.length === 0) {
    alert('Tidak ada data proposal untuk diekspor.');
    return;
  }

  const headers = [
    'kode_registrasi', 'nomor_surat', 'tanggal_masuk', 'pemohon_ketua',
    'lembaga_pokmas', 'kontak_wa', 'desa_kelurahan', 'judul_proposal',
    'seksi_penelaah', 'mekanisme_pelaksanaan', 'anggaran_rp', 'status',
    'catatan_admin', 'link_pdf'
  ];

  const escapeCsvCell = (val) => {
    const str = String(val === null || val === undefined ? '' : val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = cachedProposals.map((item) => [
    item.tracking_code,
    item.nomor_surat,
    formatDateTimeWITA(item.created_at),
    item.applicant_name,
    item.organization_name,
    item.applicant_phone,
    item.village_name,
    item.proposal_title,
    item.review_section,
    item.execution_mechanism,
    item.budget_amount,
    item.status,
    item.admin_notes,
    item.pdf_url
  ].map(escapeCsvCell).join(','));

  const csvContent = '﻿' + [headers.join(','), ...rows].join('
');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Rekap_SiProposal_Bunta_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

async function handleImportCSV(event) {
  const file = event.target.files?.[0];
  if (!file || !supabaseClient) return;

  try {
    const text = await file.text();
    const lines = text.split(/?
/).filter((l) => l.trim() !== '');
    if (lines.length < 2) throw new Error('File CSV kosong atau hanya berisi header.');

    const delimiter = lines[0].includes(';') ? ';' : ',';
    const parseRow = (rowStr) => {
      const result = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < rowStr.length; i++) {
        const ch = rowStr[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === delimiter && !inQuotes) {
          result.push(current.trim());
          current = '';
        } else {
          current += ch;
        }
      }
      result.push(current.trim());
      return result;
    };

    const headers = parseRow(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, ''));
    const recordsToUpsert = [];
    const nowIso = new Date().toISOString();

    for (let i = 1; i < lines.length; i++) {
      const cols = parseRow(lines[i]);
      const rowObj = {};
      headers.forEach((h, idx) => { rowObj[h] = cols[idx] || ''; });

      const code = rowObj.kode_registrasi || rowObj.tracking_code || rowObj.id || generateTrackingCode();
      const title = rowObj.judul_proposal || rowObj.proposal_title || rowObj.judul;
      if (!title) continue;

      recordsToUpsert.push({
        id: code,
        tracking_code: code,
        nomor_surat: rowObj.nomor_surat || '-',
        applicant_name: rowObj.pemohon_ketua || rowObj.applicant_name || '-',
        ketua: rowObj.pemohon_ketua || rowObj.applicant_name || '-',
        organization_name: rowObj.lembaga_pokmas || rowObj.organization_name || '-',
        nama_pengusul: rowObj.lembaga_pokmas || rowObj.organization_name || '-',
        applicant_phone: rowObj.kontak_wa || rowObj.applicant_phone || '-',
        kontak: rowObj.kontak_wa || rowObj.applicant_phone || '-',
        village_name: rowObj.desa_kelurahan || rowObj.village_name || '-',
        wilayah: rowObj.desa_kelurahan || rowObj.village_name || '-',
        proposal_title: title,
        judul: title,
        review_section: rowObj.seksi_penelaah || rowObj.review_section || 'Seksi Pemerintahan',
        seksi_tujuan: rowObj.seksi_penelaah || rowObj.review_section || 'Seksi Pemerintahan',
        execution_mechanism: rowObj.mekanisme_pelaksanaan || rowObj.execution_mechanism || 'Swakelola POKMAS',
        mekanisme: rowObj.mekanisme_pelaksanaan || rowObj.execution_mechanism || 'Swakelola POKMAS',
        budget_amount: Number(String(rowObj.anggaran_rp || rowObj.budget_amount || '0').replace(/[^0-9]/g, '') || 0),
        anggaran: String(rowObj.anggaran_rp || rowObj.budget_amount || '0'),
        status: rowObj.status || 'Menunggu Verifikasi',
        admin_notes: rowObj.catatan_admin || rowObj.admin_notes || 'Diimpor via CSV',
        pdf_url: rowObj.link_pdf || rowObj.pdf_url || '',
        updated_at: nowIso
      });
    }

    if (recordsToUpsert.length === 0) {
      throw new Error('Tidak ada baris data valid yang dapat diimpor.');
    }

    const { error } = await supabaseClient.from('proposals').upsert(recordsToUpsert, { onConflict: 'id' });
    if (error) throw error;

    alert(`Berhasil mengimpor ${recordsToUpsert.length} data proposal ke database.`);
    await loadAdminProposals();
  } catch (err) {
    alert(`Gagal impor CSV: ${err.message}`);
  } finally {
    event.target.value = '';
  }
}

// ============================================================================
// CETAK SURAT TANDA TERIMA, LEMBAR DISPOSISI & REGISTER REKAP
// ============================================================================
function printProposalById(proposalId) {
  const item = cachedProposals.find((p) => String(p.id) === String(proposalId));
  if (!item) return;
  printProposalDocument(item, 'LEMBAR DISPOSISI & VERIFIKASI PROPOSAL');
}

function printProposalDocument(item, documentTitle) {
  const printWrapper = document.getElementById('printAreaWrapper');
  if (!printWrapper) return;

  const historyRows = (item.history_log || []).map((h, idx) => `
    <tr>
      <td style="border:1px solid #334155; padding:5px 8px; text-align:center;">${idx + 1}</td>
      <td style="border:1px solid #334155; padding:5px 8px;">${escapeHtml(formatDateTimeWITA(h.timestamp))}</td>
      <td style="border:1px solid #334155; padding:5px 8px;">${escapeHtml(h.actor || '-')}</td>
      <td style="border:1px solid #334155; padding:5px 8px;"><strong>${escapeHtml(h.action || '-')}</strong><br/>${escapeHtml(h.note || '')}</td>
    </tr>
  `).join('');

  printWrapper.innerHTML = `
    <div style="font-family: 'Times New Roman', serif; color: #000; max-width: 190mm; margin: 0 auto; font-size: 12pt; line-height: 1.4;">
      <div style="text-align: center; border-bottom: 3px double #000; padding-bottom: 8px; margin-bottom: 14px;">
        <div style="font-size: 13pt; font-weight: bold;">PEMERINTAH KABUPATEN BANGGAI</div>
        <div style="font-size: 15pt; font-weight: bold;">KECAMATAN BUNTA</div>
        <div style="font-size: 10pt; font-style: italic;">Alamat: Jl. Trans Sulawesi Kecamatan Bunta, Kabupaten Banggai, Sulawesi Tengah</div>
      </div>

      <div style="text-align: center; margin-bottom: 14px;">
        <div style="font-size: 13pt; font-weight: bold; text-decoration: underline;">${escapeHtml(documentTitle)}</div>
        <div style="font-size: 11pt; margin-top: 2px;">Kode Registrasi Sistem (SiProposal): <strong>${escapeHtml(item.tracking_code)}</strong></div>
      </div>

      <table style="width: 100%; border-collapse: collapse; font-size: 11pt; margin-bottom: 14px;">
        <tr><td style="width: 34%; padding: 4px 0;">Nomor Surat Permohonan</td><td style="width: 2%;">:</td><td><strong>${escapeHtml(item.nomor_surat)}</strong></td></tr>
        <tr><td style="padding: 4px 0;">Tanggal Pengajuan</td><td>:</td><td>${escapeHtml(formatDateTimeWITA(item.created_at))}</td></tr>
        <tr><td style="padding: 4px 0;">Nama Pemohon / Ketua</td><td>:</td><td>${escapeHtml(item.applicant_name)}</td></tr>
        <tr><td style="padding: 4px 0;">Lembaga / POKMAS</td><td>:</td><td>${escapeHtml(item.organization_name)}</td></tr>
        <tr><td style="padding: 4px 0;">Desa / Kelurahan</td><td>:</td><td>${escapeHtml(item.village_name)}</td></tr>
        <tr><td style="padding: 4px 0;">Kontak WhatsApp / HP</td><td>:</td><td>${escapeHtml(item.applicant_phone)}</td></tr>
        <tr><td style="padding: 4px 0; vertical-align: top;">Judul Usulan Proposal</td><td style="vertical-align: top;">:</td><td><strong>${escapeHtml(item.proposal_title)}</strong></td></tr>
        <tr><td style="padding: 4px 0;">Seksi Penelaah Tujuan</td><td>:</td><td>${escapeHtml(item.review_section)}</td></tr>
        <tr><td style="padding: 4px 0;">Mekanisme Pelaksanaan</td><td>:</td><td>${escapeHtml(item.execution_mechanism)}</td></tr>
        <tr><td style="padding: 4px 0;">Estimasi Anggaran Usulan</td><td>:</td><td><strong>${escapeHtml(formatRupiah(item.budget_amount))}</strong></td></tr>
        <tr><td style="padding: 4px 0;">Status Verifikasi Terkini</td><td>:</td><td><strong>${escapeHtml(item.status)}</strong></td></tr>
        <tr><td style="padding: 4px 0; vertical-align: top;">Catatan Verifikator / Disposisi</td><td style="vertical-align: top;">:</td><td>${escapeHtml(item.admin_notes || '-')}</td></tr>
      </table>

      <div style="font-size: 11pt; font-weight: bold; margin-bottom: 6px;">Riwayat Audit Pengajuan &amp; Perbaikan Berkas:</div>
      <table style="width: 100%; border-collapse: collapse; font-size: 9.5pt; margin-bottom: 20px;">
        <thead>
          <tr style="background: #f1f5f9;">
            <th style="border:1px solid #334155; padding:5px 8px; width: 32px;">No</th>
            <th style="border:1px solid #334155; padding:5px 8px; width: 145px;">Waktu (WITA)</th>
            <th style="border:1px solid #334155; padding:5px 8px; width: 110px;">Pihak</th>
            <th style="border:1px solid #334155; padding:5px 8px;">Aktivitas &amp; Keterangan</th>
          </tr>
        </thead>
        <tbody>${historyRows}</tbody>
      </table>

      <div style="display: flex; justify-content: space-between; margin-top: 24px; font-size: 11pt;">
        <div style="width: 45%; text-align: center;">
          <div>Pemohon / Ketua Kelompok,</div>
          <div style="height: 55px;"></div>
          <div style="font-weight: bold; text-decoration: underline;">${escapeHtml(item.applicant_name)}</div>
        </div>
        <div style="width: 48%; text-align: center;">
          <div>Bunta, ${new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })}</div>
          <div>Petugas Verifikator / Admin Kecamatan,</div>
          <div style="height: 55px;"></div>
          <div style="font-weight: bold;">( ........................................ )</div>
        </div>
      </div>

      <div style="margin-top: 18px; font-size: 8.5pt; color: #475569; border-top: 1px dashed #94a3b8; padding-top: 4px; text-align: right;">
        Dicetak otomatis dari SiProposal Kecamatan Bunta • Develop by Djamaludin Musa, SKM
      </div>
    </div>
  `;

  window.print();
}

function printRecapRegister() {
  if (!cachedProposals || cachedProposals.length === 0) {
    alert('Belum ada data proposal untuk dicetak.');
    return;
  }
  const printWrapper = document.getElementById('printAreaWrapper');
  if (!printWrapper) return;

  const rowsHtml = cachedProposals.map((item, idx) => `
    <tr>
      <td style="border:1px solid #334155; padding:4px 6px; text-align:center;">${idx + 1}</td>
      <td style="border:1px solid #334155; padding:4px 6px; font-family:monospace; font-weight:bold;">${escapeHtml(item.tracking_code)}</td>
      <td style="border:1px solid #334155; padding:4px 6px;">${escapeHtml(item.nomor_surat)}</td>
      <td style="border:1px solid #334155; padding:4px 6px;">${escapeHtml(item.organization_name)}<br/><small>${escapeHtml(item.village_name)}</small></td>
      <td style="border:1px solid #334155; padding:4px 6px;">${escapeHtml(item.proposal_title)}</td>
      <td style="border:1px solid #334155; padding:4px 6px;">${escapeHtml(item.review_section)}</td>
      <td style="border:1px solid #334155; padding:4px 6px; text-align:right;">${escapeHtml(formatRupiah(item.budget_amount))}</td>
      <td style="border:1px solid #334155; padding:4px 6px;">${escapeHtml(item.status)}</td>
    </tr>
  `).join('');

  printWrapper.innerHTML = `
    <div style="font-family: Arial, sans-serif; color: #000; font-size: 9.5pt;">
      <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 12px;">
        <div style="font-size: 12pt; font-weight: bold;">PEMERINTAH KABUPATEN BANGGAI — KECAMATAN BUNTA</div>
        <div style="font-size: 11pt; font-weight: bold;">REGISTER REKAPITULASI PENGAJUAN PROPOSAL MASUK</div>
        <div style="font-size: 8.5pt;">Dicetak pada: ${escapeHtml(formatDateTimeWITA(new Date().toISOString()))}</div>
      </div>
      <table style="width: 100%; border-collapse: collapse; font-size: 8.5pt;">
        <thead>
          <tr style="background: #e2e8f0;">
            <th style="border:1px solid #334155; padding:5px;">No</th>
            <th style="border:1px solid #334155; padding:5px;">Kode</th>
            <th style="border:1px solid #334155; padding:5px;">No. Surat</th>
            <th style="border:1px solid #334155; padding:5px;">Pengusul / Desa</th>
            <th style="border:1px solid #334155; padding:5px;">Judul Proposal</th>
            <th style="border:1px solid #334155; padding:5px;">Seksi Penelaah</th>
            <th style="border:1px solid #334155; padding:5px;">Anggaran</th>
            <th style="border:1px solid #334155; padding:5px;">Status</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div style="margin-top: 10px; font-size: 8pt; text-align: right;">SiProposal Kecamatan Bunta • Develop by Djamaludin Musa, SKM</div>
    </div>
  `;

  window.print();
}

// ============================================================================
// UTILITAS
// ============================================================================
function getStatusBadgeClass(status) {
  switch (status) {
    case 'Disetujui / Direkomendasikan':
      return 'bg-emerald-100 text-emerald-800';
    case 'Sedang Ditelaah Seksi':
      return 'bg-sky-100 text-sky-800';
    case 'Perlu Perbaikan Berkas':
      return 'bg-amber-100 text-amber-800';
    case 'Ditolak':
      return 'bg-rose-100 text-rose-800';
    default:
      return 'bg-slate-200 text-slate-800';
  }
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

document.addEventListener('DOMContentLoaded', () => {
  initNavigationHistory();
  renderView('home');
});
