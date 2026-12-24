import { apiRequest, apiEnabled, getSession } from './api-client.js';

// Only encode the selected pixels. Never send the original file, metadata or OCR text.
export function sampleReader(dialog) {
  const panel = document.createElement('details');
  panel.className = 'rx-sample';
  panel.hidden = true;
  panel.innerHTML = `<summary>Thử Gemini với ảnh mẫu</summary>
    <p>Chỉ dùng mẫu giả lập. Không gửi đơn thật, thông tin cá nhân hoặc dữ liệu sức khỏe. Google có thể dùng ảnh để cải thiện dịch vụ.</p>
    <label>Cắt phía trên <input type="range" min="0" max="95" value="0"></label>
    <label>Cắt phía dưới <input type="range" min="0" max="95" value="0"></label>
    <canvas></canvas>
    <label><input type="checkbox"> Tôi đủ 18 tuổi, đã kiểm tra ảnh mẫu trên và đồng ý gửi phần này đến Google Gemini.</label>
    <button type="button" disabled>Gửi ảnh mẫu cho Gemini</button>
    <p role="status"></p><div hidden><pre></pre><button type="button">Dùng bản đọc này</button></div>`;
  dialog.querySelector('.rx-file').append(panel);
  const [top,bottom,consent] = panel.querySelectorAll('input');
  const [send,use] = panel.querySelectorAll('button');
  const canvas=panel.querySelector('canvas'), reply=panel.querySelector('div');
  const info=panel.querySelector('[role=status]');
  let image, job;
  function invalidate() {
    job?.abort();
    job=null;
    consent.checked=false;
    send.disabled=true;
    info.textContent='';
    reply.hidden=true;
    reply.querySelector('pre').textContent='';
  }
  function clear() {
    invalidate();
    image=null;
    panel.open=false;
    panel.hidden=true;
    canvas.width=canvas.height=1;
  }
  function crop() {
    invalidate();
    if (!image?.naturalWidth) return;
    const w=image.naturalWidth, h=image.naturalHeight;
    const y=Math.floor(h*top.valueAsNumber/100);
    const height=Math.max(1,h-y-Math.floor(h*bottom.valueAsNumber/100));
    const scale=Math.min(1,1700/Math.max(w,height));
    canvas.width=Math.max(1,Math.round(w*scale));
    canvas.height=Math.max(1,Math.round(height*scale));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,y,w,height,0,0,canvas.width,canvas.height);
  }
  for (const slider of [top,bottom]) slider.oninput=()=>{
    const other=slider===top?bottom:top;
    slider.value=Math.min(slider.valueAsNumber,95-other.valueAsNumber);
    crop();
  };
  consent.onchange=()=>{send.disabled=!consent.checked || !!job;};
  send.onclick=async()=>{
    if (!consent.checked || job || !image) return;
    invalidate();
    const current=job=new AbortController();
    info.textContent='Gemini đang đọc ảnh mẫu…';
    try {
      const jpeg=canvas.toDataURL('image/jpeg',0.86).split(',')[1];
      if (jpeg.length>1400000) { info.textContent='Hãy cắt ảnh nhỏ hơn.'; return; }
      const {lines}=await apiRequest('/api/rx-ai',{method:'POST',signal:current.signal,body:{jpeg,sampleConsent:true}});
      if (current!==job) return;
      const {productOnly} = await import('./prescription.js?v=3');
      if (current!==job) return;
      const products = lines.map(productOnly).filter(Boolean);
      if (!products.length) { info.textContent='Chưa đọc rõ tên thuốc. Hãy kiểm tra ảnh.'; return; }
      reply.querySelector('pre').textContent=products.join('\n');
      reply.hidden=false;
      info.textContent='Đối chiếu với ảnh trước khi thay danh sách.';
    } catch {
      if (current===job) info.textContent='Gemini chưa khả dụng hoặc hết lượt. Giữ kết quả trên máy hoặc nhập tay.';
    } finally { if (current===job) { job=null; consent.checked=false;send.disabled=true; } }
  };
  use.onclick=()=>{
    const field=dialog.querySelector('#rx-lines');
    if (field.readOnly || reply.hidden) return;
    field.value=reply.querySelector('pre').textContent;
    field.dispatchEvent(new Event('input'));
    dialog.querySelector('.rx-file > [role=status]').textContent='Bản đọc Gemini. Hãy kiểm tra từng dòng.';
    panel.open=false;
    field.focus();
  };
  dialog.addEventListener('close',invalidate);
  return { clear, async offer(photo) {
    clear();
    if (!apiEnabled || getSession()?.user.role!=='CUSTOMER') return;
    const current=job=new AbortController();
    try {
      const {enabled}=await apiRequest('/api/rx-ai',{auth:false,signal:current.signal});
      await photo.decode();
      if (!enabled || current!==job || !dialog.open) return;
      top.value=bottom.value=0;
      image=photo;
      crop();
      panel.hidden=false;
    } catch { /* Older servers and offline mode retain local OCR. */ }
  }};
}
