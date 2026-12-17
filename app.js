// ============================================================================
// SiProposal - Kecamatan Bunta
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

function initNavigationHistory() {
  // Dorong state awal agar tombol Back browser/HP tidak langsung menutup tab
  window.history.replaceState({ view: 'home', step: 0 }, '', '#home');
  window.history.pushState({ view: 'home', step: 1 }, '', '#home');

  window.addEventListener('popstate', (event) => {
    // Jika ada modal terbuka, tutup modal terlebih dahulu sebagai 1 langkah mundur
    const openModal = document.querySelector('#successModal:not(.hidden), #adminEditModal:not(.hidden)');
    if (openModal) {
      openModal.classList.add('hidden');
      window.history.pushState({ view: currentView, step: navigationStack.length }, '', `#${currentView}`);
      return;
    }

    if (navigationStack.length > 1) {
      navigationStack.pop();
      const previousView = navigationStack[navigationStack.length - 1] || 'home';
      renderView(previousView, false);
      // Jaga buffer history agar tombol back berikutnya tetap aman di dalam aplikasi
      if (navigationStack.length === 1) {
        window.history.pushState({ view: 'home', step: 1 }, '', '#home');
      }
    } else {
      // Sudah di beranda: tetap bertahan di halaman beranda, jangan tutup browser
      renderView('home', false);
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
  // Tutup modal terlebih dahulu jika ada yang terbuka
  const openModal = document.querySelector('#successModal:not(.hidden), #adminEditModal:not(.hidden)');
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
  // Reset stack kembali ke beranda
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

  // Tampilkan tombol Kembali di header hanya jika bukan di beranda
  const btnNavBack = document.getElementById('btnNavBack');
  if (btnNavBack) {
    if (viewName === 'home') {
      btnNavBack.classList.add('hidden');
    } else {
      btnNavBack.classList.remove('hidden');
    }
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
    const safeFileName = `${trackingCode}_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

    let pdfUrl = '';
    const { data: uploadData, error: uploadError } = await supabaseClient.storage
      .from('proposal-files')
      .upload(safeFileName, file, { contentType: 'application/pdf', upsert: false });

    if (!uploadError && uploadData) {
      const { data: publicUrlData } = supabaseClient.storage
        .from('proposal-files')
        .getPublicUrl(safeFileName);
      pdfUrl = publicUrlData?.publicUrl || '';
    }

    const payload = {
      tracking_code: trackingCode,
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
      admin_notes: 'Proposal diterima sistem dan menunggu verifikasi awal.'
    };

    const { error: insertError } = await supabaseClient
      .from('proposals')
      .insert([payload]);

    if (insertError) throw insertError;

    document.getElementById('proposalForm').reset();
    document.getElementById('generatedCodeDisplay').textContent = trackingCode;
    document.getElementById('successModal').classList.remove('hidden');
  } catch (err) {
    alert(`Gagal mengirim proposal: ${err.message || err}`);
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
});

// ============================================================================
// PELACAKAN PROPOSAL (KODE 3 KARAKTER)
// ============================================================================
document.getElementById('trackForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = document.getElementById('trackingCodeInput').value.trim().toLowerCase();
  const container = document.getElementById('trackResultContainer');
  const btn = document.getElementById('btnSearchTrack');

  if (!/^[a-z]{2}[0-9]$/.test(code)) {
    container.classList.remove('hidden');
    container.innerHTML = `<div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">Format kode tidak valid. Masukkan 2 huruf kecil diikuti 1 angka (contoh: <span class="font-mono font-bold">ab8</span>).</div>`;
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Mencari...';

  try {
    const { data, error } = await supabaseClient
      .from('proposals')
      .select('*')
      .eq('tracking_code', code)
      .maybeSingle();

    if (error) throw error;

    container.classList.remove('hidden');
    if (!data) {
      container.innerHTML = `<div class="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">Proposal dengan kode <span class="font-mono font-bold">${code}</span> tidak ditemukan. Periksa kembali kode registrasi Anda.</div>`;
      return;
    }

    const badgeColor = getStatusBadgeClass(data.status);
    container.innerHTML = `
      <div class="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <span class="text-[11px] font-bold uppercase text-slate-400">Kode Registrasi</span>
            <div class="font-mono text-lg font-extrabold text-sky-900">${data.tracking_code}</div>
          </div>
          <span class="px-3 py-1 rounded-full text-xs font-bold ${badgeColor}">${data.status}</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><span class="text-slate-500 block">Judul Proposal:</span><strong class="text-slate-900">${escapeHtml(data.proposal_title)}</strong></div>
          <div><span class="text-slate-500 block">Pemohon / Lembaga:</span><strong class="text-slate-900">${escapeHtml(data.applicant_name)} (${escapeHtml(data.organization_name)})</strong></div>
          <div><span class="text-slate-500 block">Desa / Kelurahan:</span><strong class="text-slate-900">${escapeHtml(data.village_name)}</strong></div>
          <div><span class="text-slate-500 block">Seksi Penelaah:</span><strong class="text-slate-900">${escapeHtml(data.review_section)}</strong></div>
          <div class="sm:col-span-2"><span class="text-slate-500 block">Mekanisme Pelaksanaan:</span><strong class="text-slate-900">${escapeHtml(data.execution_mechanism)}</strong></div>
        </div>
        <div class="p-3 rounded-xl bg-white border border-slate-200 text-xs">
          <span class="font-bold text-slate-700 block mb-1">Catatan / Disposisi Kecamatan:</span>
          <p class="text-slate-600">${escapeHtml(data.admin_notes || '-')}</p>
        </div>
      </div>
    `;
  } catch (err) {
    container.classList.remove('hidden');
    container.innerHTML = `<div class="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">Terjadi kendala koneksi: ${escapeHtml(err.message)}</div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Cek Status';
  }
});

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

    // 1. Cek kredensial pada tabel admin_accounts Supabase jika tersedia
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

    // 2. Fallback kredensial default adminbunta
    if (!authenticated && username === 'adminbunta' && password === 'Bunta2026!') {
      authenticated = true;
    }

    if (!authenticated) {
      throw new Error('Username atau password admin tidak sesuai.');
    }

    isAdminLoggedIn = true;
    sessionStorage.setItem('siproposal_admin_logged_in', 'true');
    // Reset field password kembali tersamar saat berhasil login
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

  container.innerHTML = `<p class="text-xs text-slate-500 text-center py-6">Memuat daftar proposal...</p>`;

  try {
    const { data, error } = await supabaseClient
      .from('proposals')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    cachedProposals = data || [];
    renderAdminTable();
  } catch (err) {
    container.innerHTML = `<p class="text-xs text-rose-600 text-center py-6">Gagal memuat data: ${escapeHtml(err.message)}</p>`;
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
      (item.applicant_name || '').toLowerCase().includes(keyword) ||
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
      ? `<a href="${escapeHtml(item.pdf_url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold text-[11px]">Lihat PDF</a>`
      : `<span class="text-[11px] text-slate-400">Tanpa PDF</span>`;

    return `
      <div class="p-4 rounded-xl border border-slate-200 bg-white hover:border-sky-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-slate-100 text-slate-800">${escapeHtml(item.tracking_code)}</span>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badgeClass}">${escapeHtml(item.status)}</span>
            <span class="text-[11px] text-slate-500">${escapeHtml(item.village_name)}</span>
          </div>
          <h4 class="font-bold text-sm text-slate-900">${escapeHtml(item.proposal_title)}</h4>
          <p class="text-xs text-slate-600">Pemohon: <strong>${escapeHtml(item.applicant_name)}</strong> (${escapeHtml(item.organization_name)}) • ${escapeHtml(item.review_section)}</p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          ${pdfLinkHtml}
          <button type="button" onclick="openAdminEditModal('${item.id}')" class="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-sky-950 font-bold text-xs transition">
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
  document.getElementById('editAdminNotes').value = item.admin_notes || '';
  document.getElementById('adminEditModal').classList.remove('hidden');
}

document.getElementById('adminUpdateForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('editProposalId').value;
  const status = document.getElementById('editStatus').value;
  const adminNotes = document.getElementById('editAdminNotes').value.trim();
  const btn = document.getElementById('btnSaveAdminUpdate');

  btn.disabled = true;
  btn.textContent = 'Menyimpan...';

  try {
    const { error } = await supabaseClient
      .from('proposals')
      .update({ status, admin_notes: adminNotes })
      .eq('id', id);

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

// Inisialisasi saat halaman dimuat
document.addEventListener('DOMContentLoaded', () => {
  initNavigationHistory();
  renderView('home');
});
