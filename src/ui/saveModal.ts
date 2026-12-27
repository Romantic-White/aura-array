import {
  applySaveEnvelope,
  downloadSaveJsonFile,
  exportCurrentSaveCodeAsync,
  parseSaveInputAsync,
  readCurrentSaveSummary,
  type SaveEnvelope,
} from '../storage/saveTransfer.ts';

function formatExportTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

export class SaveModalController {
  private readonly onClose: () => void;
  private readonly playClick: () => void;
  private readonly onSaveImported: () => void;

  private pendingEnvelope: SaveEnvelope | null = null;
  private pendingSourceKind: 'code' | 'json' = 'code';
  private draftImportText = '';
  private exportNotice: { tone: 'ok' | 'info' | 'warn'; text: string } | null = null;
  private importNotice: { tone: 'ok' | 'info' | 'warn'; text: string } | null = null;
  private renderSeq = 0;

  constructor(
    onClose: () => void,
    playClick: () => void,
    onSaveImported: () => void
  ) {
    this.onClose = onClose;
    this.playClick = playClick;
    this.onSaveImported = onSaveImported;
  }

  resetSession(): void {
    this.pendingEnvelope = null;
    this.draftImportText = '';
    this.exportNotice = null;
    this.importNotice = null;
  }

  renderInto(container: HTMLElement): void {
    container.innerHTML = '';
    container.classList.add('modal-panel-codex', 'modal-panel-save');

    const currentSummary = readCurrentSaveSummary();
    const seq = ++this.renderSeq;
    const exportCodePromise = exportCurrentSaveCodeAsync();

    // 1. Header
    const header = document.createElement('div');
    header.className = 'codex-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'codex-title-group';
    titleGroup.innerHTML = `
      <span class="codex-seal save-seal" aria-hidden="true">档</span>
      <div>
        <h2 class="codex-title">存档管理 · 跨端迁移</h2>
        <div class="codex-sub">复制单行存档码或导出 JSON 文件，在电脑、手机与不同浏览器间无阻同步进度</div>
      </div>
    `;

    const closeX = document.createElement('button');
    closeX.type = 'button';
    closeX.id = 'btn-save-close-x';
    closeX.className = 'codex-close-x';
    closeX.textContent = '×';
    closeX.setAttribute('aria-label', '关闭存档管理');
    closeX.addEventListener('click', () => {
      this.playClick();
      this.onClose();
    });

    header.append(titleGroup, closeX);

    // 2. Body (Scrollable for desktop & mobile)
    const body = document.createElement('div');
    body.className = 'codex-body save-body';

    // Current browser overview strip
    const overview = document.createElement('section');
    overview.className = 'save-overview-card';
    overview.innerHTML = `
      <div class="save-overview-title">当前浏览器存档概览</div>
      <div class="save-overview-grid">
        <div class="save-stat-cell is-gold">
          <span>道韵余额</span>
          <strong>${currentSummary.daoEssence}</strong>
          <em>修行 ${currentSummary.upgradeLevels}/${currentSummary.upgradeMax}</em>
        </div>
        <div class="save-stat-cell">
          <span>历史最高波次</span>
          <strong>${currentSummary.highestWave > 0 ? `第 ${currentSummary.highestWave} 波` : '尚未出阵'}</strong>
          <em>历练 ${currentSummary.totalRuns} 局</em>
        </div>
        <div class="save-stat-cell">
          <span>仙阵榜战绩</span>
          <strong>${currentSummary.leaderboardCount} 条</strong>
          <em>Top 50 快照</em>
        </div>
        <div class="save-stat-cell">
          <span>已关注器灵</span>
          <strong>${currentSummary.wishlistCount} 枚</strong>
          <em>引导${currentSummary.tutorialDone ? '已完成' : '未完成'}</em>
        </div>
      </div>
    `;

    // Main two-column split: Export (left) & Import (right)
    const columns = document.createElement('div');
    columns.className = 'save-columns';

    // ==================== Left: Export Section ====================
    const exportCol = document.createElement('section');
    exportCol.className = 'save-section-card';

    const exportHead = document.createElement('div');
    exportHead.className = 'save-section-head';
    exportHead.innerHTML = `
      <h3>导出与备份</h3>
      <span>完整打包道韵、仙阵榜、关注器灵与引导</span>
    `;

    const exportActions = document.createElement('div');
    exportActions.className = 'save-btn-row';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.id = 'btn-save-copy-code';
    copyBtn.className = 'primary-cta cta-compact save-btn-primary';
    copyBtn.textContent = '复制存档码';

    const downloadBtn = document.createElement('button');
    downloadBtn.type = 'button';
    downloadBtn.id = 'btn-save-download-json';
    downloadBtn.className = 'icon-btn btn-accent-gold save-btn-secondary';
    downloadBtn.textContent = '导出存档文件 (.json)';

    exportActions.append(copyBtn, downloadBtn);

    const codeLabelRow = document.createElement('div');
    codeLabelRow.className = 'save-field-row';
    const codeLabel = document.createElement('label');
    codeLabel.className = 'save-field-label';
    codeLabel.htmlFor = 'save-export-textarea';
    codeLabel.textContent = '正在生成压缩存档码…';

    const selectAllBtn = document.createElement('button');
    selectAllBtn.type = 'button';
    selectAllBtn.id = 'btn-save-select-all';
    selectAllBtn.className = 'mini-btn';
    selectAllBtn.textContent = '全选';

    codeLabelRow.append(codeLabel, selectAllBtn);

    const exportTextarea = document.createElement('textarea');
    exportTextarea.id = 'save-export-textarea';
    exportTextarea.className = 'save-textarea is-readonly';
    exportTextarea.readOnly = true;
    exportTextarea.spellcheck = false;
    exportTextarea.rows = 4;
    exportTextarea.value = '';

    void exportCodePromise.then(({ code, codeVersion }) => {
      if (seq !== this.renderSeq) return;
      exportTextarea.value = code;
      const fmtTag = codeVersion === 2 ? 'AURA2 压缩' : 'AURA1';
      codeLabel.textContent = `单行存档码（${fmtTag} · 共 ${code.length} 字符，兼容旧版 AURA1）`;
    });

    const exportNoticeEl = document.createElement('div');
    exportNoticeEl.className = `save-notice${this.exportNotice ? ` is-${this.exportNotice.tone}` : ' is-hidden'}`;
    exportNoticeEl.textContent = this.exportNotice?.text ?? '';

    const setExportNotice = (tone: 'ok' | 'info' | 'warn', text: string): void => {
      this.exportNotice = { tone, text };
      exportNoticeEl.className = `save-notice is-${tone}`;
      exportNoticeEl.textContent = text;
    };

    const selectExportTextarea = (): void => {
      exportTextarea.focus();
      exportTextarea.select();
      try {
        exportTextarea.setSelectionRange(0, exportTextarea.value.length);
      } catch {
        // Ignore on unsupported mobile inputs
      }
    };

    selectAllBtn.addEventListener('click', () => {
      this.playClick();
      selectExportTextarea();
      setExportNotice('info', '已全选存档码，可直接复制或长按拷贝。');
    });

    exportTextarea.addEventListener('focus', () => {
      selectExportTextarea();
    });

    copyBtn.addEventListener('click', () => {
      this.playClick();
      void exportCodePromise.then(({ code }) => {
        if (seq !== this.renderSeq) return;
        const text = exportTextarea.value || code;
        const fallbackCopy = (): void => {
          selectExportTextarea();
          let ok = false;
          try {
            ok = document.execCommand('copy');
          } catch {
            ok = false;
          }
          if (ok) {
            setExportNotice('ok', '已复制单行存档码，可直接在手机或另一浏览器粘贴导入。');
          } else {
            setExportNotice('info', '已为您全选存档码，请长按输入框或按 Ctrl+C 复制。');
          }
        };

        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard
            .writeText(text)
            .then(() => {
              setExportNotice('ok', '已复制单行存档码，可直接在手机或另一浏览器粘贴导入。');
            })
            .catch(() => {
              fallbackCopy();
            });
        } else {
          fallbackCopy();
        }
      });
    });

    downloadBtn.addEventListener('click', () => {
      this.playClick();
      const { filename } = downloadSaveJsonFile();
      setExportNotice('ok', `已导出存档文件：${filename}`);
    });

    exportCol.append(exportHead, exportActions, codeLabelRow, exportTextarea, exportNoticeEl);

    // ==================== Right: Import Section ====================
    const importCol = document.createElement('section');
    importCol.className = 'save-section-card';

    const importHead = document.createElement('div');
    importHead.className = 'save-section-head';
    importHead.innerHTML = `
      <h3>导入与恢复</h3>
      <span>先核验再覆盖，防误操作与错档损坏</span>
    `;

    const importActions = document.createElement('div');
    importActions.className = 'save-btn-row';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.id = 'save-import-file';
    fileInput.accept = '.json,.txt,application/json,text/plain';
    fileInput.className = 'save-file-input-hidden';

    const pickFileBtn = document.createElement('button');
    pickFileBtn.type = 'button';
    pickFileBtn.id = 'btn-save-pick-file';
    pickFileBtn.className = 'icon-btn btn-accent-gold save-btn-secondary';
    pickFileBtn.textContent = '选择存档文件导入';

    const readClipBtn = document.createElement('button');
    readClipBtn.type = 'button';
    readClipBtn.id = 'btn-save-read-clipboard';
    readClipBtn.className = 'icon-btn save-btn-secondary';
    readClipBtn.textContent = '读取剪贴板';

    importActions.append(fileInput, pickFileBtn, readClipBtn);

    const importLabelRow = document.createElement('div');
    importLabelRow.className = 'save-field-row';
    const importLabel = document.createElement('label');
    importLabel.className = 'save-field-label';
    importLabel.htmlFor = 'save-import-textarea';
    importLabel.textContent = '粘贴存档码 (AURA2:/AURA1:) 或 .json 存档原文';

    const importInlineBtns = document.createElement('div');
    importInlineBtns.className = 'save-inline-btns';

    const verifyBtn = document.createElement('button');
    verifyBtn.type = 'button';
    verifyBtn.id = 'btn-save-verify';
    verifyBtn.className = 'mini-btn is-on';
    verifyBtn.textContent = '校验预览';

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.id = 'btn-save-clear';
    clearBtn.className = 'mini-btn';
    clearBtn.textContent = '清空';

    importInlineBtns.append(verifyBtn, clearBtn);
    importLabelRow.append(importLabel, importInlineBtns);

    const importTextarea = document.createElement('textarea');
    importTextarea.id = 'save-import-textarea';
    importTextarea.className = 'save-textarea';
    importTextarea.spellcheck = false;
    importTextarea.rows = 4;
    importTextarea.placeholder = '在此长按粘贴 AURA2:...（兼容旧版 AURA1:...）存档码，或粘贴导出的 JSON 原文';
    importTextarea.value = this.draftImportText;

    const importNoticeEl = document.createElement('div');
    importNoticeEl.className = `save-notice${this.importNotice ? ` is-${this.importNotice.tone}` : ' is-hidden'}`;
    importNoticeEl.textContent = this.importNotice?.text ?? '';

    const runVerify = async (rawText: string): Promise<void> => {
      this.draftImportText = rawText;
      const result = await parseSaveInputAsync(rawText);
      if (seq !== this.renderSeq) return;
      if (!result.ok) {
        this.pendingEnvelope = null;
        this.importNotice = { tone: 'warn', text: result.message };
      } else {
        this.pendingEnvelope = result.envelope;
        this.pendingSourceKind = result.sourceKind;
        const kindLabel =
          result.sourceKind === 'json'
            ? 'JSON 存档文件'
            : result.codeVersion === 2
              ? 'AURA2 压缩存档码'
              : '旧版 AURA1 存档码';
        this.importNotice = {
          tone: 'info',
          text: `校验通过（${kindLabel} · 校验和 ${result.envelope.checksum}），请核对下方对比后确认覆盖。`,
        };
      }
      this.renderInto(container);
    };

    pickFileBtn.addEventListener('click', () => {
      this.playClick();
      fileInput.value = '';
      fileInput.click();
    });

    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        runVerify(text);
      };
      reader.onerror = () => {
        this.pendingEnvelope = null;
        this.importNotice = { tone: 'warn', text: '读取所选文件失败，请确认文件未被占用或受损。' };
        this.renderInto(container);
      };
      reader.readAsText(file, 'utf-8');
    });

    readClipBtn.addEventListener('click', () => {
      this.playClick();
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        navigator.clipboard
          .readText()
          .then((text) => {
            if (!text.trim()) {
              this.importNotice = {
                tone: 'info',
                text: '剪贴板为空，请先复制存档码，或直接长按下方输入框粘贴。',
              };
              this.renderInto(container);
              return;
            }
            runVerify(text);
          })
          .catch(() => {
            this.importNotice = {
              tone: 'info',
              text: '当前浏览器限制自动读取剪贴板，请直接点击或长按下方输入框手动粘贴。',
            };
            this.renderInto(container);
            importTextarea.focus();
          });
      } else {
        this.importNotice = {
          tone: 'info',
          text: '当前浏览器不支持一键读取剪贴板，请长按下方输入框粘贴后点击「校验预览」。',
        };
        this.renderInto(container);
        importTextarea.focus();
      }
    });

    importTextarea.addEventListener('input', () => {
      this.draftImportText = importTextarea.value;
    });

    importTextarea.addEventListener('paste', () => {
      window.setTimeout(() => {
        if (importTextarea.value.trim().length > 0) {
          runVerify(importTextarea.value);
        }
      }, 20);
    });

    verifyBtn.addEventListener('click', () => {
      this.playClick();
      runVerify(importTextarea.value);
    });

    clearBtn.addEventListener('click', () => {
      this.playClick();
      this.draftImportText = '';
      this.pendingEnvelope = null;
      this.importNotice = null;
      this.renderInto(container);
    });

    importCol.append(importHead, importActions, importLabelRow, importTextarea, importNoticeEl);

    // Verification Preview & Confirm Overwrite Panel
    if (this.pendingEnvelope) {
      const env = this.pendingEnvelope;
      const inc = env.summary;
      const preview = document.createElement('div');
      preview.className = 'save-preview-box';
      preview.id = 'save-import-preview';

      preview.innerHTML = `
        <div class="save-preview-head">
          <strong>待导入存档核验预览</strong>
          <span>${this.pendingSourceKind === 'code' ? '存档码' : 'JSON 文件'} · 导出于 ${formatExportTime(env.exportedAt)}</span>
        </div>
        <div class="save-compare-grid">
          <div class="save-compare-row is-header">
            <span>项目</span>
            <span>当前浏览器</span>
            <span>待导入存档</span>
          </div>
          <div class="save-compare-row">
            <span>道韵余额 / 修行</span>
            <span>${currentSummary.daoEssence} · ${currentSummary.upgradeLevels}/${currentSummary.upgradeMax}</span>
            <strong class="is-incoming">${inc.daoEssence} · ${inc.upgradeLevels}/${inc.upgradeMax}</strong>
          </div>
          <div class="save-compare-row">
            <span>历史最高波次</span>
            <span>${currentSummary.highestWave > 0 ? `第 ${currentSummary.highestWave} 波` : '—'}</span>
            <strong class="is-incoming">${inc.highestWave > 0 ? `第 ${inc.highestWave} 波` : '—'}</strong>
          </div>
          <div class="save-compare-row">
            <span>仙阵榜战绩 / 关注</span>
            <span>${currentSummary.leaderboardCount} 条 · ${currentSummary.wishlistCount} 枚</span>
            <strong class="is-incoming">${inc.leaderboardCount} 条 · ${inc.wishlistCount} 枚</strong>
          </div>
        </div>
      `;

      const confirmRow = document.createElement('div');
      confirmRow.className = 'save-confirm-row';

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.id = 'btn-save-confirm-import';
      confirmBtn.className = 'primary-cta cta-compact save-confirm-btn';
      confirmBtn.textContent = '确认覆盖当前存档';
      confirmBtn.addEventListener('click', () => {
        if (!this.pendingEnvelope) return;
        applySaveEnvelope(this.pendingEnvelope);
        this.pendingEnvelope = null;
        this.draftImportText = '';
        this.importNotice = {
          tone: 'ok',
          text: '✦ 存档已导入并立即生效！道韵修行、仙阵榜与已关注器灵均已同步刷新。',
        };
        this.onSaveImported();
        this.renderInto(container);
      });

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.id = 'btn-save-cancel-preview';
      cancelBtn.className = 'icon-btn';
      cancelBtn.textContent = '取消';
      cancelBtn.addEventListener('click', () => {
        this.playClick();
        this.pendingEnvelope = null;
        this.importNotice = null;
        this.renderInto(container);
      });

      confirmRow.append(confirmBtn, cancelBtn);
      preview.appendChild(confirmRow);
      importCol.appendChild(preview);
    }

    columns.append(exportCol, importCol);
    body.append(overview, columns);

    // 3. Footer
    const footer = document.createElement('div');
    footer.className = 'codex-footer';

    const hint = document.createElement('span');
    hint.className = 'codex-footer-hint';
    hint.textContent = '纯本地离线存档 · 包含道韵修行、Top 50 仙阵榜、已关注器灵与引导状态';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.id = 'btn-save-close';
    backBtn.className = 'icon-btn btn-confirm-safe';
    backBtn.textContent = '返回';
    backBtn.addEventListener('click', () => {
      this.playClick();
      this.onClose();
    });

    footer.append(hint, backBtn);
    container.append(header, body, footer);
  }
}
