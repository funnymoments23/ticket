import { randomBytes } from 'node:crypto';
import { config } from '../src/config.js';
import { hashPassword } from '../src/modules/identity/password.js';
import { initialAvailability, takeTickets } from '../src/modules/orders/inventory.js';

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

// Mật khẩu dùng chung cho các tài khoản mẫu (không phải tài khoản admin).
export const DEMO_PASSWORD = 'demo123456';

// Khoá tư vấn của PostgreSQL để hai lần chạy seed đồng thời không tạo dữ liệu trùng.
const SEED_LOCK_ID = 742001;

const DEMO_ACCOUNTS = [
  {
    email: 'organizer@ticket.local',
    fullName: 'Ban tổ chức Sao Mai',
    role: 'ORGANIZER',
    organizationName: 'Sao Mai Events',
  },
  { email: 'buyer@ticket.local', fullName: 'Nguyễn Văn An', role: 'BUYER' },
  { email: 'buyer2@ticket.local', fullName: 'Trần Thị Bình', role: 'BUYER' },
];

// Tạo tài khoản admin nếu chưa có. Chạy lại nhiều lần không tạo trùng
// và không ghi đè mật khẩu admin đã đổi.
export async function seedAdmin(prisma, { email, password }) {
  const normalizedEmail = email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) return existing;

  try {
    return await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash: await hashPassword(password),
        fullName: 'Quản trị viên',
        role: 'ADMIN',
      },
    });
  } catch (err) {
    // Hai tiến trình seed chạy cùng lúc: tiến trình kia vừa tạo admin trước.
    if (err.code === 'P2002') return prisma.user.findUnique({ where: { email: normalizedEmail } });
    throw err;
  }
}

function demoEventSpecs(now) {
  const at = (days, extraHours = 0) => new Date(now.getTime() + days * DAY + extraHours * HOUR);

  return [
    {
      title: 'Đêm nhạc mùa đông 2026',
      description:
        'Đêm nhạc acoustic với các ban nhạc sinh viên và khách mời. Hạng VIP số lượng giới hạn, hạng Thường dành cho đông đảo khán giả.',
      venue: 'Nhà hát Lớn Hà Nội',
      startAt: at(10),
      endAt: at(10, 3),
      status: 'APPROVED',
      ticketTypes: [
        { name: 'VIP', price: 500_000, quantityTotal: 1 },
        { name: 'Thường', price: 250_000, quantityTotal: 40 },
      ],
      paidTicket: {
        orderCode: 'DEMOORDER001',
        buyerEmail: 'buyer@ticket.local',
        ticketTypeName: 'Thường',
        quantity: 1,
      },
    },
    {
      title: 'Workshop nhiếp ảnh sinh viên',
      description:
        'Buổi workshop thực hành nhiếp ảnh cơ bản và chỉnh màu bằng điện thoại. Người tham dự mang theo điện thoại hoặc máy ảnh cá nhân.',
      venue: 'Đại học Bách khoa Hà Nội',
      startAt: at(14),
      endAt: at(14, 3),
      status: 'APPROVED',
      ticketTypes: [
        { name: 'Tham dự', price: 120_000, quantityTotal: 30, saleStartAt: at(2), saleEndAt: at(12) },
      ],
    },
    {
      title: 'Hội thảo khởi nghiệp cho sinh viên',
      description: 'Chia sẻ kinh nghiệm xây dựng ý tưởng và gọi vốn từ các cựu sinh viên. Chương trình dành cho sinh viên quan tâm khởi nghiệp.',
      venue: 'Trường Đại học Kinh tế Quốc dân',
      startAt: at(21),
      endAt: at(21, 4),
      status: 'DRAFT',
      ticketTypes: [
        { name: 'Thường', price: 80_000, quantityTotal: 60 },
        { name: 'Ưu đãi sinh viên', price: 50_000, quantityTotal: 40 },
      ],
    },
    {
      title: 'Cuộc thi tranh biện liên trường',
      description: 'Vòng chung kết cuộc thi tranh biện dành cho sinh viên các trường đại học.',
      venue: 'Hội trường Thư Viện Tạ Quang Bửu',
      startAt: at(18),
      endAt: at(18, 4),
      status: 'PENDING_REVIEW',
      ticketTypes: [{ name: 'Khán giả', price: 60_000, quantityTotal: 120 }],
    },
    {
      title: 'Đêm hài độc thoại mở màn',
      description: 'Đêm diễn hài độc thoại của các sinh viên yêu thích sân khấu.',
      venue: 'Rạp Công Nhân',
      startAt: at(25),
      endAt: at(25, 2),
      status: 'REJECTED',
      rejectReason: 'Mô tả chưa nêu rõ nội dung chương trình và thành phần tham gia. Hãy bổ sung rồi gửi duyệt lại.',
      ticketTypes: [{ name: 'Thường', price: 180_000, quantityTotal: 80 }],
    },
  ];
}

async function ensureDemoAccount(tx, account, passwordHash) {
  const existing = await tx.user.findUnique({ where: { email: account.email } });
  if (existing) return { user: existing, created: false };

  const user = await tx.user.create({
    data: {
      email: account.email,
      passwordHash,
      fullName: account.fullName,
      role: account.role,
      organizationName: account.role === 'ORGANIZER' ? account.organizationName : null,
    },
  });
  return { user, created: true };
}

async function ensureDemoEvent(tx, { organizerId, adminId, now, spec }) {
  const existing = await tx.event.findFirst({
    where: { organizerId, title: spec.title },
    include: { ticketTypes: { orderBy: { id: 'asc' } } },
  });
  if (existing) return { event: existing, created: false };

  const reviewed = spec.status === 'APPROVED' || spec.status === 'REJECTED';
  const event = await tx.event.create({
    data: {
      organizerId,
      title: spec.title,
      description: spec.description,
      venue: spec.venue,
      startAt: spec.startAt,
      endAt: spec.endAt,
      status: spec.status,
      rejectReason: spec.rejectReason ?? null,
      reviewedById: reviewed ? adminId : null,
      reviewedAt: reviewed ? now : null,
      ticketTypes: {
        create: spec.ticketTypes.map((ticketType) => ({
          ...ticketType,
          saleStartAt: ticketType.saleStartAt ?? null,
          saleEndAt: ticketType.saleEndAt ?? null,
          available: initialAvailability(ticketType.quantityTotal),
        })),
      },
    },
    include: { ticketTypes: { orderBy: { id: 'asc' } } },
  });
  return { event, created: true };
}

// Tạo một đơn đã thanh toán kèm vé mẫu để demo ngay trang Vé của tôi và check-in
// mà không cần cấu hình VNPay. Vé được trừ khỏi kho qua inventory của module orders.
async function ensureDemoPaidTicket(tx, { event, spec, accounts, now }) {
  const paidTicket = spec.paidTicket;
  if (!paidTicket) return false;

  const existing = await tx.order.findUnique({ where: { code: paidTicket.orderCode } });
  if (existing) return false;

  const buyer = accounts.get(paidTicket.buyerEmail);
  const ticketType = event.ticketTypes.find((type) => type.name === paidTicket.ticketTypeName);
  if (!buyer || !ticketType) {
    throw new Error(`Không dựng được vé mẫu cho sự kiện "${spec.title}".`);
  }

  const taken = await takeTickets(tx, {
    eventId: event.id,
    ticketTypeId: ticketType.id,
    quantity: paidTicket.quantity,
  });
  if (!taken) {
    throw new Error(`Không còn đủ vé để dựng vé mẫu cho sự kiện "${spec.title}".`);
  }

  const totalAmount = paidTicket.quantity * ticketType.price;
  const ticketCodes = Array.from({ length: paidTicket.quantity }, () => randomBytes(16).toString('hex'));

  await tx.order.create({
    data: {
      code: paidTicket.orderCode,
      userId: buyer.id,
      eventId: event.id,
      status: 'PAID',
      totalAmount,
      expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
      paidAt: now,
      items: {
        create: [
          { ticketTypeId: ticketType.id, quantity: paidTicket.quantity, unitPrice: ticketType.price },
        ],
      },
      payments: {
        create: [
          {
            provider: 'VNPAY',
            amount: totalAmount,
            status: 'SUCCESS',
            providerTxnNo: 'DEMO-TXN-001',
            responseCode: '00',
            rawPayload: { source: 'seed-demo' },
          },
        ],
      },
      tickets: {
        create: ticketCodes.map((code) => ({
          code,
          ticketTypeId: ticketType.id,
          eventId: event.id,
        })),
      },
    },
  });
  return true;
}

// Tạo tài khoản mẫu, sự kiện ở đủ bốn trạng thái và một vé đã thanh toán.
// Chạy lại nhiều lần không tạo trùng và không ghi đè dữ liệu đã có.
export async function seedDemo(prisma, { admin, password = DEMO_PASSWORD, now = new Date() } = {}) {
  if (!admin) throw new Error('seedDemo cần tài khoản admin đã tạo trước.');
  const passwordHash = await hashPassword(password);

  return prisma.$transaction(
    async (tx) => {
      // Hai tiến trình seed chạy cùng lúc sẽ xếp hàng ở đây; tiến trình sau thấy dữ liệu đã có và bỏ qua.
      await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(${SEED_LOCK_ID}::bigint)) AS lock_acquired`;

      const accounts = new Map();
      const createdAccounts = [];
      for (const account of DEMO_ACCOUNTS) {
        const { user, created } = await ensureDemoAccount(tx, account, passwordHash);
        accounts.set(account.email, user);
        if (created) createdAccounts.push(account.email);
      }

      const organizer = accounts.get('organizer@ticket.local');
      const events = [];
      for (const spec of demoEventSpecs(now)) {
        const { event, created } = await ensureDemoEvent(tx, {
          organizerId: organizer.id,
          adminId: admin.id,
          now,
          spec,
        });
        const paidTicketCreated = await ensureDemoPaidTicket(tx, { event, spec, accounts, now });
        events.push({
          title: event.title,
          status: event.status,
          created,
          paidTicketCreated,
        });
      }

      return { accountsCreated: createdAccounts, events };
    },
    { maxWait: 10_000, timeout: 20_000 },
  );
}

if (import.meta.main) {
  const { prisma } = await import('../src/db.js');
  try {
    const admin = await seedAdmin(prisma, {
      email: config.adminEmail,
      password: config.adminPassword,
    });
    const demo = await seedDemo(prisma, { admin });
    const createdEvents = demo.events.filter((event) => event.created).length;
    console.log(`Tài khoản admin: ${admin.email}`);
    console.log(`Tài khoản mẫu (mật khẩu ${DEMO_PASSWORD}): organizer@ticket.local, buyer@ticket.local, buyer2@ticket.local`);
    console.log(
      `Dữ liệu demo: ${createdEvents} sự kiện mới, ${demo.events.length - createdEvents} sự kiện đã có; ` +
        'vé mẫu đã thanh toán cho buyer@ticket.local.',
    );
  } finally {
    await prisma.$disconnect();
  }
}
