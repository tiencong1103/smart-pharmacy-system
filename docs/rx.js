export function installPrescription(conversation) {
  const dialog = document.createElement('dialog');
  dialog.className = 'rx-editor';
  dialog.setAttribute('aria-labelledby', 'rx-title');
  dialog.innerHTML = `
    <header><div><span class="eyebrow">PHARMALINK</span><h2 id="rx-title">Danh sách thuốc</h2></div>
      <button aria-label="Đóng" data-close>×</button></header>
    <div class="rx-body">
      <section class="rx-list">
        <label for="rx-lines">Tên thuốc và hàm lượng</label>
        <p>Nhập mỗi thuốc trên một dòng.</p>
        <textarea id="rx-lines" rows="6" spellcheck="false" placeholder="Ví dụ&#10;Paracetamol 500 mg&#10;Vitamin C 500 mg"></textarea>
        <label class="rx-check"><input type="checkbox"> Tôi đã kiểm tra tên thuốc và hàm lượng.</label>
        <p data-note role="alert"></p>
      </section>
    </div>
    <footer><button data-clear>Xóa đơn</button><button data-apply class="button button-primary">Lưu danh sách</button></footer>`;
  document.body.append(dialog);
  const get = q => dialog.querySelector(q);
  const text = get('textarea'), checked = get('.rx-check [type=checkbox]'), apply = get('[data-apply]');
  const note = get('[data-note]');
  const message = document.querySelector('#message-input');
  const triggers = [];
  let target;
  function update() {
    const ready = checked.checked && !!text.value.trim();
    apply.disabled = !ready;
    checked.disabled = !text.value.trim();
    note.textContent = '';
    for (const button of triggers) {
      button.textContent = button.dataset.chat ? (ready ? 'Chèn danh sách thuốc' : '+ Đơn thuốc')
        : ready ? '✓ Danh sách thuốc đã kiểm tra' : '+ Nhập danh sách thuốc';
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
  function reset() {
    text.value = '';
    checked.checked = false;
    update();
  }
  get('[data-clear]').onclick = reset;
  get('[data-close]').onclick = () => dialog.close();
  text.oninput = () => { checked.checked = false; update(); };
  checked.onchange = update;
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
