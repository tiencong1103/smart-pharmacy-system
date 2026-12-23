import { apiRequest, getSession } from './api-client.js';

const ordersPath = '/api/care/orders';
let orders = [];
let revision = 0;
export function currentOrders() { return orders; }

export async function syncOrders() {
  const request = ++revision;
  const session = getSession();
  if (!session) { orders = []; return; }
  const { data } = await apiRequest(ordersPath);
  if (getSession()?.user.id !== session.user.id) return;
  if (request !== revision) return;
  if (JSON.stringify(data) !== JSON.stringify(orders)) {
    orders = data;
    window.dispatchEvent(new Event('orders-updated'));
  }
}

export async function createOrder(body) {
  const seller = getSession()?.user.id;
  const { id, order } = await apiRequest(ordersPath, { method: 'POST', body });
  if (getSession()?.user.id !== seller) throw new Error('Phiên đăng nhập đã thay đổi.');
  // Older launchers return only the id. Never repeat a successful POST.
  if (!order) {
    try { await syncOrders(); } catch { /* The order is already saved. */ }
    const saved = orders.find(item => item.id === id);
    if (saved) return saved;
    throw Object.assign(new Error('Đã lưu đơn ' + id + '. Mở Lịch sử bán hàng để kiểm tra.'), { saved:true });
  }
  revision++;
  orders = [order, ...orders.filter(item => item.id !== id)];
  window.dispatchEvent(new Event('orders-updated'));
  return order;
}
export async function confirmOrder(id) {
  await apiRequest(ordersPath + '/' + encodeURIComponent(id) + '/confirm', { method: 'POST' });
  await syncOrders();
}
export function watchOrders(handler) {
  window.addEventListener('orders-updated', handler);
  const poll = () => {
    if (!document.hidden && ['CUSTOMER','PHARMACY'].includes(getSession()?.user.role)) {
      syncOrders().catch(error => console.warn('Đồng bộ đơn hàng', error.message));
    }
  };
  poll();
  setInterval(poll, 8000);
}
