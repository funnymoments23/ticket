import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { formatVnpDate, sign, signData, verifySignature } from '../src/modules/payments/vnpay.js';

const SECRET = 'khoa-thu';

const params = {
  vnp_TxnRef: 'ABC123',
  vnp_Amount: '30000000',
  vnp_OrderInfo: 'Thanh toan don ABC123',
  vnp_ResponseCode: '00',
  vnp_TmnCode: 'TESTCODE',
};

function signed(input = params) {
  return { ...input, vnp_SecureHashType: 'HmacSHA512', vnp_SecureHash: sign(input, SECRET) };
}

describe('signData', () => {
  it('xếp tham số theo tên và mã hoá khoảng trắng thành dấu +', () => {
    expect(signData(params)).toBe(
      'vnp_Amount=30000000&vnp_OrderInfo=Thanh+toan+don+ABC123&vnp_ResponseCode=00&vnp_TmnCode=TESTCODE&vnp_TxnRef=ABC123',
    );
  });

  it('bỏ qua chữ ký, loại chữ ký và tham số rỗng', () => {
    expect(signData({ b: '2', a: '1', empty: '', vnp_SecureHash: 'x', vnp_SecureHashType: 'y' })).toBe('a=1&b=2');
  });

  it('mã hoá ký tự đặc biệt như code mẫu của VNPay', () => {
    expect(signData({ vnp_ReturnUrl: 'http://localhost:3000/a?b=1&c=đ' })).toBe(
      'vnp_ReturnUrl=http%3A%2F%2Flocalhost%3A3000%2Fa%3Fb%3D1%26c%3D%C4%91',
    );
  });
});

describe('sign', () => {
  it('là HMAC-SHA512 dạng hex của chuỗi ký', () => {
    expect(sign(params, SECRET)).toBe(createHmac('sha512', SECRET).update(signData(params)).digest('hex'));
  });
});

describe('verifySignature', () => {
  it('chấp nhận tham số được ký đúng, kể cả chữ ký viết hoa', () => {
    expect(verifySignature(signed(), SECRET)).toBe(true);
    const upper = signed();
    upper.vnp_SecureHash = upper.vnp_SecureHash.toUpperCase();
    expect(verifySignature(upper, SECRET)).toBe(true);
  });

  it('từ chối khi tham số bị sửa sau khi ký', () => {
    expect(verifySignature({ ...signed(), vnp_Amount: '100' }, SECRET)).toBe(false);
    expect(verifySignature({ ...signed(), vnp_ResponseCode: '24' }, SECRET)).toBe(false);
    expect(verifySignature({ ...signed(), vnp_Extra: '1' }, SECRET)).toBe(false);
  });

  it('từ chối khi sai khoá, thiếu chữ ký hoặc chữ ký không phải hex', () => {
    expect(verifySignature(signed(), 'khoa-khac')).toBe(false);
    expect(verifySignature(params, SECRET)).toBe(false);
    expect(verifySignature({ ...params, vnp_SecureHash: 'zz' }, SECRET)).toBe(false);
  });

  it('luôn từ chối khi chưa cấu hình khoá, kể cả với chữ ký tạo bằng khoá rỗng', () => {
    const forged = { ...params, vnp_SecureHash: sign(params, '') };
    expect(verifySignature(forged, '')).toBe(false);
    expect(verifySignature(forged, undefined)).toBe(false);
  });

  it('từ chối tham số lặp tên', () => {
    expect(verifySignature({ ...signed(), vnp_Amount: ['30000000', '1'] }, SECRET)).toBe(false);
  });
});

describe('formatVnpDate', () => {
  it('đổi sang giờ Việt Nam, dạng yyyyMMddHHmmss', () => {
    expect(formatVnpDate(new Date('2026-12-04T17:30:05.123Z'))).toBe('20261205003005');
  });
});
