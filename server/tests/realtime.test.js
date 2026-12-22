import { createServer } from 'node:http';
import request from 'supertest';
import { io as connectSocket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { expireOverdueOrders } from '../src/modules/orders/order.service.js';
import { attachRealtime, closeRealtime } from '../src/modules/realtime/socket.js';
import { sign } from '../src/modules/payments/vnpay.js';
import { prisma, resetDb } from './helpers/db.js';
import { cancelOrder, createEvent, createUser, placeOrder } from './helpers/orders.js';

const app = createApp();
const SETTLE_MS = 150;

let httpServer;
let realtimeServer;
let baseUrl;
let sockets = [];
let organizer;
let buyer;
let event;
let otherEvent;
let vip;
let standard;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function openSocket() {
  const socket = connectSocket(baseUrl, { transports: ['websocket'], forceNew: true, reconnection: false });
  sockets.push(socket);
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

async function joinRoom(socket, eventId) {
  expect(await socket.timeout(2000).emitWithAck('join:event', eventId)).toEqual({ ok: true });
}

function collectAvailability(socket, count, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const updates = [];
    const timer = setTimeout(() => {
      socket.off('availability', onAvailability);
      reject(new Error(`Chỉ nhận được ${updates.length}/${count} sự kiện availability.`));
    }, timeoutMs);
    function onAvailability(payload) {
      updates.push(payload);
      if (updates.length === count) {
        clearTimeout(timer);
        socket.off('availability', onAvailability);
        resolve(updates);
      }
    }
    socket.on('availability', onAvailability);
  });
}

async function joinPair() {
  const room = await openSocket();
  const other = await openSocket();
  await joinRoom(room, event.id);
  await joinRoom(other, otherEvent.id);
  const otherUpdates = [];
  other.on('availability', (payload) => otherUpdates.push(payload));
  return { room, other, otherUpdates };
}

function ipnParams(order, overrides = {}) {
  const params = {
    vnp_TmnCode: 'TESTCODE',
    vnp_Amount: String(order.totalAmount * 100),
    vnp_BankCode: 'NCB',
    vnp_BankTranNo: 'VNP14000001',
    vnp_CardType: 'ATM',
    vnp_OrderInfo: `Thanh toan don ${order.code}`,
    vnp_PayDate: '20261204103000',
    vnp_ResponseCode: '00',
    vnp_TransactionNo: '14000001',
    vnp_TransactionStatus: '00',
    vnp_TxnRef: order.code,
    ...overrides,
  };
  return { ...params, vnp_SecureHashType: 'HmacSHA512', vnp_SecureHash: sign(params, config.vnpHashSecret) };
}

function ipn(params) {
  return request(app).get('/api/payments/vnpay/ipn').query(params);
}

async function hold(items) {
  const res = await placeOrder(app, buyer, event.id, items);
  expect(res.status).toBe(201);
  return res.body.order;
}

beforeAll(async () => {
  httpServer = createServer(app);
  realtimeServer = attachRealtime(httpServer);
  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

afterEach(() => {
  for (const socket of sockets) socket.disconnect();
  sockets = [];
});

beforeEach(async () => {
  await resetDb();
  organizer = await createUser('ORGANIZER');
  buyer = await createUser('BUYER');
  event = await createEvent(organizer.id, {
    ticketTypes: [
      { name: 'VIP', price: 500_000, quantityTotal: 5 },
      { name: 'Thường', price: 150_000, quantityTotal: 100 },
    ],
  });
  [vip, standard] = event.ticketTypes;
  otherEvent = await createEvent(organizer.id, { ticketTypes: [{ name: 'Khác', quantityTotal: 10 }] });
});

afterAll(async () => {
  await closeRealtime(realtimeServer);
  await prisma.$disconnect();
});

describe('phát số vé còn lại qua Socket.IO', () => {
  it('tạo đơn giữ chỗ: phòng của sự kiện nhận số vé mới, phòng khác không nhận', async () => {
    const { room, otherUpdates } = await joinPair();
    const updates = collectAvailability(room, 2);

    const res = await placeOrder(app, buyer, event.id, [
      { ticketTypeId: vip.id, quantity: 2 },
      { ticketTypeId: standard.id, quantity: 3 },
    ]);

    expect(res.status).toBe(201);
    expect(await updates).toEqual([
      { ticketTypeId: vip.id, available: 3 },
      { ticketTypeId: standard.id, available: 97 },
    ]);
    await sleep(SETTLE_MS);
    expect(otherUpdates).toEqual([]);
  });

  it('huỷ đơn: phòng của sự kiện nhận số vé trả lại, phòng khác không nhận', async () => {
    const { room, otherUpdates } = await joinPair();
    const holdUpdates = collectAvailability(room, 2);
    const order = await hold([
      { ticketTypeId: vip.id, quantity: 2 },
      { ticketTypeId: standard.id, quantity: 3 },
    ]);
    await holdUpdates;

    const updates = collectAvailability(room, 2);
    const res = await cancelOrder(app, buyer, order.id);

    expect(res.status).toBe(200);
    expect(await updates).toEqual([
      { ticketTypeId: vip.id, available: 5 },
      { ticketTypeId: standard.id, available: 100 },
    ]);
    await sleep(SETTLE_MS);
    expect(otherUpdates).toEqual([]);
  });

  it('đơn hết hạn: phòng của sự kiện nhận số vé trả lại, phòng khác không nhận', async () => {
    const { room, otherUpdates } = await joinPair();
    const holdUpdates = collectAvailability(room, 2);
    const order = await hold([
      { ticketTypeId: vip.id, quantity: 2 },
      { ticketTypeId: standard.id, quantity: 3 },
    ]);
    await holdUpdates;
    await prisma.order.update({ where: { id: order.id }, data: { expiresAt: new Date(Date.now() - 1000) } });

    const updates = collectAvailability(room, 2);
    const expired = await expireOverdueOrders();

    expect(expired).toBe(1);
    expect(await updates).toEqual([
      { ticketTypeId: vip.id, available: 5 },
      { ticketTypeId: standard.id, available: 100 },
    ]);
    await sleep(SETTLE_MS);
    expect(otherUpdates).toEqual([]);
  });

  it('thanh toán thất bại: phòng của sự kiện nhận số vé trả lại', async () => {
    const { room, otherUpdates } = await joinPair();
    const holdUpdates = collectAvailability(room, 2);
    const order = await hold([
      { ticketTypeId: vip.id, quantity: 2 },
      { ticketTypeId: standard.id, quantity: 1 },
    ]);
    await holdUpdates;

    const updates = collectAvailability(room, 2);
    const res = await ipn(ipnParams(order, { vnp_ResponseCode: '24', vnp_TransactionStatus: '02', vnp_TransactionNo: '0' }));

    expect(res.body).toEqual({ RspCode: '00', Message: 'Confirm Success' });
    expect(await updates).toEqual([
      { ticketTypeId: vip.id, available: 5 },
      { ticketTypeId: standard.id, available: 100 },
    ]);
    await sleep(SETTLE_MS);
    expect(otherUpdates).toEqual([]);
  });

  it('thanh toán thành công đơn đang giữ chỗ: số vé không đổi nên không phát sự kiện', async () => {
    const { room } = await joinPair();
    const holdUpdates = collectAvailability(room, 1);
    const order = await hold([{ ticketTypeId: vip.id, quantity: 2 }]);
    await holdUpdates;

    const updates = [];
    room.on('availability', (payload) => updates.push(payload));
    const res = await ipn(ipnParams(order));
    await sleep(SETTLE_MS);

    expect(res.body).toEqual({ RspCode: '00', Message: 'Confirm Success' });
    expect(updates).toEqual([]);
  });

  it('thanh toán muộn giữ lại được vé: phát số vé vừa bị trừ', async () => {
    const { room } = await joinPair();
    const holdUpdates = collectAvailability(room, 1);
    const order = await hold([{ ticketTypeId: vip.id, quantity: 2 }]);
    await holdUpdates;
    await prisma.order.update({ where: { id: order.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const expireUpdates = collectAvailability(room, 1);
    await expireOverdueOrders();
    await expireUpdates;

    const updates = collectAvailability(room, 1);
    const res = await ipn(ipnParams(order));

    expect(res.body).toEqual({ RspCode: '00', Message: 'Confirm Success' });
    expect(await updates).toEqual([{ ticketTypeId: vip.id, available: 3 }]);
  });

  it('tăng số lượng hạng vé của sự kiện đã duyệt: phát số vé còn lại mới', async () => {
    const room = await openSocket();
    await joinRoom(room, event.id);
    const updates = collectAvailability(room, 1);

    const res = await request(app)
      .patch(`/api/organizer/ticket-types/${vip.id}`)
      .set('Cookie', organizer.cookie)
      .send({ quantityTotal: 8 });

    expect(res.status).toBe(200);
    expect(await updates).toEqual([{ ticketTypeId: vip.id, available: 8 }]);
  });

  it('rời phòng thì không nhận cập nhật nữa', async () => {
    const room = await openSocket();
    await joinRoom(room, event.id);
    expect(await room.timeout(2000).emitWithAck('leave:event', event.id)).toEqual({ ok: true });

    const updates = [];
    room.on('availability', (payload) => updates.push(payload));
    await placeOrder(app, buyer, event.id, [{ ticketTypeId: vip.id, quantity: 1 }]);
    await sleep(SETTLE_MS);

    expect(updates).toEqual([]);
  });
});
