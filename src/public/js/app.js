(function () {
  const initialRaw = document.getElementById('initialStateData');
  const initialState = initialRaw
    ? JSON.parse(initialRaw.textContent || '{}')
    : { notes: [], meta: { categories: [], tags: [] }, filters: {} };

  const state = {
    notes: initialState.notes || [],
    meta: initialState.meta || {
      activeCount: 0,
      archivedCount: 0,
      pinnedCount: 0,
      categories: [],
      tags: [],
    },
    filters: {
      q: (initialState.filters && initialState.filters.q) || '',
      category: (initialState.filters && initialState.filters.category) || 'all',
      tag: (initialState.filters && initialState.filters.tag) || 'all',
      view: (initialState.filters && initialState.filters.view) || 'active',
      pinned: Boolean(initialState.filters && initialState.filters.pinned),
    },
    selectedColor: 'default',
    pendingDeleteId: null,
  };

  // Elements
  const notesContainer = document.getElementById('notesContainer');
  const searchInput = document.getElementById('searchInput');
  const searchClearBtn = document.getElementById('searchClearBtn');
  const categoryList = document.getElementById('categoryList');
  const tagList = document.getElementById('tagList');
  const viewTitle = document.getElementById('viewTitle');
  const resultSummary = document.getElementById('resultSummary');
  const resetFiltersBtn = document.getElementById('resetFiltersBtn');
  const activeCountBadge = document.getElementById('activeCountBadge');
  const pinnedCountBadge = document.getElementById('pinnedCountBadge');
  const archivedCountBadge = document.getElementById('archivedCountBadge');

  const sidebar = document.getElementById('sidebar');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');

  const noteModal = document.getElementById('noteModal');
  const noteModalTitle = document.getElementById('noteModalTitle');
  const noteForm = document.getElementById('noteForm');
  const noteIdInput = document.getElementById('noteId');
  const noteTitleInput = document.getElementById('noteTitle');
  const noteCategoryInput = document.getElementById('noteCategory');
  const noteTagsInput = document.getElementById('noteTags');
  const notePinnedInput = document.getElementById('notePinned');
  const noteContentInput = document.getElementById('noteContent');
  const notePreviewBox = document.getElementById('notePreview');
  const noteFormError = document.getElementById('noteFormError');
  const colorPicker = document.getElementById('colorPicker');
  const tabWriteBtn = document.getElementById('tabWriteBtn');
  const tabPreviewBtn = document.getElementById('tabPreviewBtn');

  const deleteModal = document.getElementById('deleteModal');
  const deleteNoteName = document.getElementById('deleteNoteName');
  const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');
  const toastEl = document.getElementById('toast');

  let toastTimer = null;
  let searchDebounce = null;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRelativeDate(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    return date.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function showToast(message, isError = false) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.toggle('is-error', isError);
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 3000);
  }

  function closeMobileSidebar() {
    sidebar.classList.remove('is-open');
    sidebarBackdrop.classList.remove('is-open');
  }

  async function apiRequest(url, options = {}) {
    const res = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      ...options,
    });

    if (res.status === 401) {
      window.location.href = '/login';
      return null;
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Terjadi kesalahan jaringan.');
    }
    return data;
  }

  async function refreshNotes() {
    const params = new URLSearchParams();
    if (state.filters.q.trim()) params.set('q', state.filters.q.trim());
    if (state.filters.category && state.filters.category !== 'all') {
      params.set('category', state.filters.category);
    }
    if (state.filters.tag && state.filters.tag !== 'all') {
      params.set('tag', state.filters.tag);
    }
    params.set('view', state.filters.view);
    if (state.filters.pinned && state.filters.view === 'active') {
      params.set('pinned', 'true');
    }

    const data = await apiRequest(`/api/notes?${params.toString()}`);
    if (!data) return;
    state.notes = data.notes || [];
    state.meta = data.meta || state.meta;
    renderAll();
  }

  function renderNoteCard(note) {
    const tagsHtml = (note.tags || [])
      .map(
        (t) =>
          `<button type="button" class="note-tag-pill" data-filter-tag="${escapeHtml(t)}">#${escapeHtml(t)}</button>`
      )
      .join('');

    const pinTitle = note.is_pinned ? 'Lepas sematan' : 'Sematkan catatan';
    const archiveLabel = note.is_archived ? 'Pulihkan' : 'Arsipkan';
    const archiveIcon = note.is_archived ? '♻️' : '🗄️';

    return `
      <article class="note-card note-color-${escapeHtml(note.color || 'default')}" data-note-id="${note.id}">
        <div class="note-card-header">
          <button type="button" class="note-category-badge" data-filter-category="${escapeHtml(note.category)}">
            ${escapeHtml(note.category)}
          </button>
          <div class="note-card-actions">
            ${
              !note.is_archived
                ? `<button type="button" class="card-icon-btn ${note.is_pinned ? 'is-pinned' : ''}" data-action="pin" title="${pinTitle}" aria-label="${pinTitle}">📌</button>`
                : ''
            }
            <button type="button" class="card-icon-btn" data-action="edit" title="Edit catatan" aria-label="Edit catatan">✏️</button>
            <button type="button" class="card-icon-btn" data-action="archive" title="${archiveLabel}" aria-label="${archiveLabel}">${archiveIcon}</button>
            <button type="button" class="card-icon-btn is-danger" data-action="delete" title="Hapus catatan" aria-label="Hapus catatan">🗑️</button>
          </div>
        </div>

        <h3 class="note-title">${escapeHtml(note.title)}</h3>

        <div class="note-content markdown-body">${note.renderedContent || '<p class="muted-empty"><em>(Tanpa isi)</em></p>'}</div>

        ${tagsHtml ? `<div class="note-tags">${tagsHtml}</div>` : ''}

        <div class="note-footer">
          <time datetime="${escapeHtml(note.updated_at)}">Diperbarui ${escapeHtml(formatRelativeDate(note.updated_at))}</time>
        </div>
      </article>
    `;
  }

  function renderNotes() {
    if (!notesContainer) return;

    if (state.notes.length === 0) {
      const hasFilters =
        state.filters.q.trim() ||
        state.filters.category !== 'all' ||
        state.filters.tag !== 'all' ||
        state.filters.pinned;

      notesContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">${state.filters.view === 'archived' ? '🗄️' : '📝'}</div>
          <h3>${
            hasFilters
              ? 'Tidak ada catatan yang cocok'
              : state.filters.view === 'archived'
                ? 'Arsip masih kosong'
                : 'Belum ada catatan'
          }</h3>
          <p>${
            hasFilters
              ? 'Coba ubah kata kunci pencarian atau reset filter yang aktif.'
              : state.filters.view === 'archived'
                ? 'Catatan yang Anda arsipkan akan tampil di sini.'
                : 'Mulai catat ide, tugas, atau materi kuliah Anda sekarang.'
          }</p>
          ${
            hasFilters
              ? '<button type="button" class="btn btn-ghost" id="emptyResetBtn">Reset Filter</button>'
              : state.filters.view === 'active'
                ? '<button type="button" class="btn btn-primary" id="emptyNewNoteBtn">+ Buat Catatan Pertama</button>'
                : ''
          }
        </div>
      `;

      const emptyReset = document.getElementById('emptyResetBtn');
      if (emptyReset) emptyReset.addEventListener('click', resetAllFilters);

      const emptyNew = document.getElementById('emptyNewNoteBtn');
      if (emptyNew) emptyNew.addEventListener('click', () => openNoteModal());
      return;
    }

    if (state.filters.view === 'active' && !state.filters.pinned) {
      const pinnedNotes = state.notes.filter((n) => n.is_pinned);
      const otherNotes = state.notes.filter((n) => !n.is_pinned);

      let html = '';
      if (pinnedNotes.length > 0) {
        html += `
          <section class="notes-group">
            <h2 class="group-heading">📌 Disematkan (${pinnedNotes.length})</h2>
            <div class="notes-grid">${pinnedNotes.map(renderNoteCard).join('')}</div>
          </section>
        `;
      }
      if (otherNotes.length > 0) {
        html += `
          <section class="notes-group">
            ${pinnedNotes.length > 0 ? `<h2 class="group-heading">Lainnya (${otherNotes.length})</h2>` : ''}
            <div class="notes-grid">${otherNotes.map(renderNoteCard).join('')}</div>
          </section>
        `;
      }
      notesContainer.innerHTML = html;
      return;
    }

    notesContainer.innerHTML = `<div class="notes-grid">${state.notes.map(renderNoteCard).join('')}</div>`;
  }

  function renderSidebarMeta() {
    if (activeCountBadge) activeCountBadge.textContent = state.meta.activeCount;
    if (pinnedCountBadge) pinnedCountBadge.textContent = state.meta.pinnedCount;
    if (archivedCountBadge) archivedCountBadge.textContent = state.meta.archivedCount;

    document.querySelectorAll('.nav-item').forEach((btn) => {
      const isArchivedBtn = btn.dataset.view === 'archived';
      const isPinnedBtn = btn.dataset.pinned === 'true';
      const active =
        (isArchivedBtn && state.filters.view === 'archived') ||
        (!isArchivedBtn && isPinnedBtn && state.filters.view === 'active' && state.filters.pinned) ||
        (!isArchivedBtn && !isPinnedBtn && state.filters.view === 'active' && !state.filters.pinned);
      btn.classList.toggle('is-active', active);
    });

    if (categoryList) {
      const categories = state.meta.categories || [];
      categoryList.innerHTML = [
        `<button type="button" class="filter-chip ${state.filters.category === 'all' ? 'is-active' : ''}" data-category="all">Semua</button>`,
        ...categories.map(
          (cat) =>
            `<button type="button" class="filter-chip ${
              state.filters.category.toLowerCase() === cat.toLowerCase() ? 'is-active' : ''
            }" data-category="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
        ),
      ].join('');
    }

    if (tagList) {
      const tags = state.meta.tags || [];
      tagList.innerHTML = [
        `<button type="button" class="filter-chip ${state.filters.tag === 'all' ? 'is-active' : ''}" data-tag="all">Semua</button>`,
        ...tags.map(
          (t) =>
            `<button type="button" class="filter-chip ${
              state.filters.tag.toLowerCase() === t.toLowerCase() ? 'is-active' : ''
            }" data-tag="${escapeHtml(t)}">#${escapeHtml(t)}</button>`
        ),
      ].join('');
    }
  }

  function renderToolbarSummary() {
    if (viewTitle) {
      if (state.filters.view === 'archived') {
        viewTitle.textContent = 'Catatan Diarsipkan';
      } else if (state.filters.pinned) {
        viewTitle.textContent = 'Catatan Disematkan';
      } else {
        viewTitle.textContent = 'Semua Catatan';
      }
    }

    const activeChips = [];
    if (state.filters.q.trim()) activeChips.push(`kata kunci "${state.filters.q.trim()}"`);
    if (state.filters.category !== 'all') activeChips.push(`kategori "${state.filters.category}"`);
    if (state.filters.tag !== 'all') activeChips.push(`tag #${state.filters.tag}`);

    if (resultSummary) {
      resultSummary.textContent =
        activeChips.length > 0
          ? `Menampilkan ${state.notes.length} catatan untuk ${activeChips.join(', ')}`
          : `Menampilkan ${state.notes.length} catatan`;
    }

    if (resetFiltersBtn) {
      resetFiltersBtn.hidden =
        !state.filters.q.trim() &&
        state.filters.category === 'all' &&
        state.filters.tag === 'all' &&
        !state.filters.pinned;
    }

    if (searchClearBtn) {
      searchClearBtn.hidden = !searchInput || !searchInput.value;
    }
  }

  function renderAll() {
    renderSidebarMeta();
    renderToolbarSummary();
    renderNotes();
  }

  function resetAllFilters() {
    state.filters.q = '';
    state.filters.category = 'all';
    state.filters.tag = 'all';
    state.filters.pinned = false;
    if (searchInput) searchInput.value = '';
    refreshNotes().catch((err) => showToast(err.message, true));
  }

  function setSelectedColor(color) {
    state.selectedColor = color || 'default';
    if (!colorPicker) return;
    colorPicker.querySelectorAll('.color-dot').forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.color === state.selectedColor);
    });
  }

  function setEditorTab(tab) {
    const isPreview = tab === 'preview';
    tabWriteBtn.classList.toggle('is-active', !isPreview);
    tabPreviewBtn.classList.toggle('is-active', isPreview);
    noteContentInput.hidden = isPreview;
    notePreviewBox.hidden = !isPreview;

    if (isPreview) {
      notePreviewBox.innerHTML = '<p class="muted-empty">Memuat pratinjau...</p>';
      apiRequest('/api/notes/preview', {
        method: 'POST',
        body: JSON.stringify({ content: noteContentInput.value }),
      })
        .then((data) => {
          if (data) {
            notePreviewBox.innerHTML =
              data.renderedContent || '<p class="muted-empty"><em>(Pratinjau kosong)</em></p>';
          }
        })
        .catch(() => {
          notePreviewBox.innerHTML = '<p class="muted-empty">Gagal memuat pratinjau.</p>';
        });
    }
  }

  function openNoteModal(note = null) {
    noteFormError.hidden = true;
    noteFormError.textContent = '';
    setEditorTab('write');

    if (note) {
      noteModalTitle.textContent = 'Edit Catatan';
      noteIdInput.value = note.id;
      noteTitleInput.value = note.title || '';
      noteCategoryInput.value = note.category || 'Umum';
      noteTagsInput.value = (note.tags || []).join(', ');
      notePinnedInput.checked = Boolean(note.is_pinned);
      noteContentInput.value = note.content || '';
      setSelectedColor(note.color || 'default');
    } else {
      noteModalTitle.textContent = 'Catatan Baru';
      noteIdInput.value = '';
      noteTitleInput.value = '';
      noteCategoryInput.value = state.filters.category !== 'all' ? state.filters.category : 'Umum';
      noteTagsInput.value = state.filters.tag !== 'all' ? state.filters.tag : '';
      notePinnedInput.checked = Boolean(state.filters.pinned);
      noteContentInput.value = '';
      setSelectedColor('default');
    }

    noteModal.hidden = false;
    setTimeout(() => noteTitleInput.focus(), 20);
  }

  function closeNoteModal() {
    noteModal.hidden = true;
  }

  function openDeleteModal(note) {
    state.pendingDeleteId = note.id;
    deleteNoteName.textContent = `"${note.title}"`;
    deleteModal.hidden = false;
  }

  function closeDeleteModal() {
    state.pendingDeleteId = null;
    deleteModal.hidden = true;
  }

  // Event bindings
  const themeBtn = document.getElementById('themeToggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      const next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try {
        localStorage.setItem('noteku-theme', next);
      } catch {}
    });
  }

  if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener('click', () => {
      sidebar.classList.toggle('is-open');
      sidebarBackdrop.classList.toggle('is-open');
    });
  }

  if (sidebarBackdrop) {
    sidebarBackdrop.addEventListener('click', closeMobileSidebar);
  }

  const openNewBtn = document.getElementById('openNewNoteBtn');
  const mobileNewBtn = document.getElementById('mobileNewNoteBtn');
  if (openNewBtn) {
    openNewBtn.addEventListener('click', () => {
      closeMobileSidebar();
      openNoteModal();
    });
  }
  if (mobileNewBtn) {
    mobileNewBtn.addEventListener('click', () => openNoteModal());
  }

  document.getElementById('closeNoteModalBtn').addEventListener('click', closeNoteModal);
  document.getElementById('cancelNoteBtn').addEventListener('click', closeNoteModal);
  noteModal.addEventListener('click', (e) => {
    if (e.target === noteModal) closeNoteModal();
  });

  document.getElementById('closeDeleteModalBtn').addEventListener('click', closeDeleteModal);
  document.getElementById('cancelDeleteBtn').addEventListener('click', closeDeleteModal);
  deleteModal.addEventListener('click', (e) => {
    if (e.target === deleteModal) closeDeleteModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!noteModal.hidden) closeNoteModal();
      if (!deleteModal.hidden) closeDeleteModal();
    }
  });

  if (colorPicker) {
    colorPicker.addEventListener('click', (e) => {
      const btn = e.target.closest('.color-dot');
      if (btn) setSelectedColor(btn.dataset.color);
    });
  }

  if (tabWriteBtn && tabPreviewBtn) {
    tabWriteBtn.addEventListener('click', () => setEditorTab('write'));
    tabPreviewBtn.addEventListener('click', () => setEditorTab('preview'));
  }

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      state.filters.q = searchInput.value;
      renderToolbarSummary();
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => {
        refreshNotes().catch((err) => showToast(err.message, true));
      }, 220);
    });
  }

  if (searchClearBtn) {
    searchClearBtn.addEventListener('click', () => {
      searchInput.value = '';
      state.filters.q = '';
      refreshNotes().catch((err) => showToast(err.message, true));
    });
  }

  if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener('click', resetAllFilters);
  }

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filters.view = btn.dataset.view === 'archived' ? 'archived' : 'active';
      state.filters.pinned = btn.dataset.pinned === 'true';
      closeMobileSidebar();
      refreshNotes().catch((err) => showToast(err.message, true));
    });
  });

  if (categoryList) {
    categoryList.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-category]');
      if (!chip) return;
      state.filters.category = chip.dataset.category;
      closeMobileSidebar();
      refreshNotes().catch((err) => showToast(err.message, true));
    });
  }

  if (tagList) {
    tagList.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-tag]');
      if (!chip) return;
      state.filters.tag = chip.dataset.tag;
      closeMobileSidebar();
      refreshNotes().catch((err) => showToast(err.message, true));
    });
  }

  if (notesContainer) {
    notesContainer.addEventListener('click', async (e) => {
      const catBadge = e.target.closest('[data-filter-category]');
      if (catBadge) {
        state.filters.category = catBadge.dataset.filterCategory;
        refreshNotes().catch((err) => showToast(err.message, true));
        return;
      }

      const tagBadge = e.target.closest('[data-filter-tag]');
      if (tagBadge) {
        state.filters.tag = tagBadge.dataset.filterTag;
        refreshNotes().catch((err) => showToast(err.message, true));
        return;
      }

      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;

      const card = actionBtn.closest('[data-note-id]');
      if (!card) return;
      const noteId = Number(card.dataset.noteId);
      const note = state.notes.find((n) => n.id === noteId);
      if (!note) return;

      const action = actionBtn.dataset.action;

      if (action === 'edit') {
        openNoteModal(note);
      } else if (action === 'delete') {
        openDeleteModal(note);
      } else if (action === 'pin') {
        try {
          const data = await apiRequest(`/api/notes/${noteId}/pin`, { method: 'PATCH' });
          if (data) {
            await refreshNotes();
            showToast(data.note.is_pinned ? 'Catatan disematkan' : 'Sematan dilepas');
          }
        } catch (err) {
          showToast(err.message, true);
        }
      } else if (action === 'archive') {
        try {
          const data = await apiRequest(`/api/notes/${noteId}/archive`, { method: 'PATCH' });
          if (data) {
            await refreshNotes();
            showToast(
              data.note.is_archived ? 'Catatan dipindahkan ke Arsip' : 'Catatan dipulihkan'
            );
          }
        } catch (err) {
          showToast(err.message, true);
        }
      }
    });
  }

  noteForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    noteFormError.hidden = true;

    const payload = {
      title: noteTitleInput.value.trim(),
      category: noteCategoryInput.value.trim() || 'Umum',
      tags: noteTagsInput.value,
      color: state.selectedColor,
      is_pinned: notePinnedInput.checked,
      content: noteContentInput.value,
    };

    if (!payload.title) {
      noteFormError.textContent = 'Judul catatan wajib diisi.';
      noteFormError.hidden = false;
      return;
    }

    const editId = noteIdInput.value ? Number(noteIdInput.value) : null;
    try {
      if (editId) {
        await apiRequest(`/api/notes/${editId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Catatan berhasil diperbarui');
      } else {
        await apiRequest('/api/notes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Catatan baru berhasil dibuat');
      }
      closeNoteModal();
      await refreshNotes();
    } catch (err) {
      noteFormError.textContent = err.message;
      noteFormError.hidden = false;
    }
  });

  confirmDeleteBtn.addEventListener('click', async () => {
    if (!state.pendingDeleteId) return;
    const id = state.pendingDeleteId;
    try {
      await apiRequest(`/api/notes/${id}`, { method: 'DELETE' });
      closeDeleteModal();
      await refreshNotes();
      showToast('Catatan telah dihapus');
    } catch (err) {
      showToast(err.message, true);
    }
  });

  // Initial render
  renderAll();
})();
