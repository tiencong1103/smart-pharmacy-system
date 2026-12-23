import { sampleReader } from "./rx-ai.js";
// Keep the image and draft in this tab only. Sending remains a separate user action.
export function installPrescription(conversation) {
  const dialog = document.createElement('dialog');
  dialog.className = 'rx-editor';
  dialog.setAttribute('aria-labelledby', 'rx-title');
  dialog.innerHTML = `
    <header><div><span class="eyebrow">PHARMALINK</span><h2 id="rx-title">Danh sách thuốc</h2></div>
      <button aria-label="Đóng" data-close>×</button></header>
    <div class="rx-body">
      <section class="rx-file">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M9 4h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3z"/><circle cx="12" cy="13" r="4"/></svg>
        <h3>Đọc ảnh đơn thuốc</h3>
        <p>Chụp rõ phần tên thuốc và hàm lượng. Mặc định, ảnh được đọc trên thiết bị.</p>
        <img alt="Ảnh đơn thuốc để đối chiếu" hidden>
        <input type="file" accept="image/*" capture="environment" hidden>
        <input type="file" accept="image/*" hidden>
        <div class="rx-actions"><button data-camera>Chụp ảnh</button><button data-pick>Chọn ảnh</button></div>
        <progress max="1" aria-label="Tiến độ đọc ảnh" hidden></progress>
        <button data-stop hidden>Dừng đọc</button>
        <p role="status" aria-live="polite"></p>
      </section>
      <section class="rx-list">
        <label for="rx-lines">Kiểm tra hoặc nhập tay</label>
        <p>Mỗi dòng một thuốc, kèm hàm lượng.</p>
        <textarea id="rx-lines" rows="6" spellcheck="false" placeholder="Ví dụ&#10;Paracetamol 500 mg&#10;Vitamin C 500 mg"></textarea>
        <p>Máy có thể đọc sai hoặc bỏ sót, nhất là chữ viết tay. Hãy đối chiếu với đơn gốc và xóa thông tin cá nhân.</p>
        <label class="rx-check"><input type="checkbox"> Tôi đã kiểm tra tên thuốc và hàm lượng.</label>
        <p data-note role="alert"></p>
      </section>
    </div>
    <footer><button data-clear>Xóa đơn</button><button data-apply class="button button-primary">Lưu danh sách</button></footer>`;
  document.body.append(dialog);
  const sample = sampleReader(dialog);
  const get = q => dialog.querySelector(q);
  const text = get('textarea'), checked = get('.rx-check [type=checkbox]'), apply = get('[data-apply]');
  const photo = get('img'), progress = get('progress'), status = get('.rx-file > [role=status]');
  const stop = get('[data-stop]'), note = get('[data-note]');
  const message = document.querySelector('#message-input');
  const triggers = [];
  let operation, target;
  function update() {
    const ready = checked.checked && !!text.value.trim() && !operation;
    apply.disabled = !ready;
    checked.disabled = !!operation || !text.value.trim();
    text.readOnly = !!operation;
    progress.hidden = stop.hidden = !operation;
    note.textContent = '';
    for (const button of triggers) {
      button.textContent = button.dataset.chat ? (ready ? 'Chèn danh sách thuốc' : '+ Đơn thuốc')
        : ready ? '✓ Danh sách thuốc đã kiểm tra' : '+ Chụp đơn thuốc hoặc nhập tay';
    }
  }
  for (const selector of ['.hero-status','#view-search [data-search-status]','[data-message-form]']) {
    const el = document.querySelector(selector);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rx-launch';
    if (selector === '[data-message-form]') {
      button.dataset.chat = '1';
      el.before(button);
    } else el.after(button);
    button.onclick = () => {
      target = button.dataset.chat ? conversation() : null;
      apply.textContent = target ? 'Chèn vào tin nhắn' : 'Lưu danh sách';
      update();
      dialog.showModal();
    };
    triggers.push(button);
  }
  function cancel() {
    operation?.abort();
    operation = null;
    update();
  }
  function clearPhoto() {
    sample.clear();
    if (photo.src) URL.revokeObjectURL(photo.src);
    photo.removeAttribute('src');
    photo.hidden = true;
  }
  function reset() {
    cancel();
    clearPhoto();
    text.value = status.textContent = '';
    checked.checked = false;
    update();
  }
  get('[data-clear]').onclick = reset;
  get('[data-close]').onclick = () => dialog.close();
  stop.onclick = () => { cancel(); if (dialog.open) sample.offer(photo); status.textContent = 'Đã dừng đọc. Bạn có thể nhập tay.'; };
  dialog.onclose = () => { if (operation) stop.click(); };
  text.oninput = () => { checked.checked = false; update(); };
  checked.onchange = update;
  const files = dialog.querySelectorAll('[type=file]');
  get('[data-camera]').onclick = () => files[0].click();
  get('[data-pick]').onclick = () => files[1].click();
  for (const input of files) input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.type.includes('svg') || file.size > 15*1024*1024) {
      status.textContent = 'Chọn ảnh JPG, PNG hoặc WebP tối đa 15 MB.';
      return;
    }
    if (text.value.trim() && !confirm('Thay danh sách hiện tại bằng kết quả đọc ảnh mới?')) return;
    cancel();
    clearPhoto();
    photo.src = URL.createObjectURL(file);
    photo.hidden = false;
    const job = operation = new AbortController();
    checked.checked = false;
    progress.value = 0;
    update();
    status.textContent = 'Đang chuẩn bị đọc ảnh…';
    try {
      const { readPrescriptionImage, medicineLabel } = await import('./prescription.js');
      job.signal.throwIfAborted();
      const rows = await readPrescriptionImage(file,{signal:job.signal,onProgress(value) {
        if (job !== operation) return;
        progress.value = value;
        status.textContent = 'Đang đọc đơn… ' + Math.round(value*100) + '%';
      }});
      if (job !== operation) return;
      if (!rows.length) {
        status.textContent = 'Không nhận ra tên thuốc. Hãy thử ảnh rõ hơn hoặc nhập tay. Danh sách cũ được giữ nguyên.';
        return;
      }
      text.value = rows.map(medicineLabel).join('\n');
      const review = rows.flatMap((r,i) => r.needsReview ? [i+1] : []);
      status.textContent = 'Đọc được ' + rows.length + ' dòng.' + (review.length ? ' Kiểm tra kỹ dòng ' + review.join(', ') + '.' : ' Hãy đối chiếu với ảnh.');
    } catch {
      if (operation === job) status.textContent = 'Chưa đọc được ảnh. Kiểm tra mạng, thử ảnh khác hoặc nhập tay.';
    } finally {
      if (operation === job) { operation = null; update(); sample.offer(photo); }
    }
  };
  apply.onclick = () => {
    if (apply.disabled) return;
    const lines = text.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    const draft = 'Chào nhà thuốc, cho mình hỏi bên bạn có các thuốc sau không?\n' + lines.join('\n');
    if (draft.length > 1000) { note.textContent = 'Danh sách quá dài. Hãy chia thành nhiều tin nhắn.'; return; }
    if (target) {
      if (conversation()?.id !== target.id) { note.textContent = 'Hãy mở lại đúng cuộc trò chuyện.'; return; }
      const content = [message.value.trim(), draft].filter(Boolean).join('\n');
      if (content.length > 1000) { note.textContent = 'Tin nhắn vượt quá 1.000 ký tự. Hãy rút gọn nội dung.'; return; }
      message.value = content;
      message.dispatchEvent(new Event('input',{bubbles:true}));
      dialog.close();
      reset();
      message.focus();
    } else {
      dialog.close();
      document.querySelectorAll('[data-search-status]').forEach(el => {
        el.textContent = 'Đã lưu trong tab này. Mở trò chuyện với nhà thuốc rồi chọn “Chèn danh sách thuốc”.';
      });
    }
  };
  update();
}
