import { describe, expect, it } from 'vitest';
import { saleState, saleWindow } from '../src/modules/events/sale-window.js';

const at = (iso) => new Date(iso);
const event = { startAt: at('2027-01-20T12:00:00Z'), endAt: at('2027-01-20T15:00:00Z') };
const beforeEvent = at('2027-01-10T00:00:00Z');

function ticketType(overrides = {}) {
  return { available: 10, saleStartAt: null, saleEndAt: null, ...overrides };
}

describe('saleWindow', () => {
  it('bỏ trống cả hai đầu: bán ngay, đến khi sự kiện bắt đầu', () => {
    expect(saleWindow(ticketType(), event)).toEqual({ opensAt: null, closesAt: event.startAt });
  });

  it('dùng thời gian mở và đóng bán nếu có', () => {
    const saleStartAt = at('2027-01-01T00:00:00Z');
    const saleEndAt = at('2027-01-15T00:00:00Z');

    expect(saleWindow(ticketType({ saleStartAt, saleEndAt }), event)).toEqual({
      opensAt: saleStartAt,
      closesAt: saleEndAt,
    });
  });

  it('đóng bán đặt sau khi sự kiện kết thúc thì bị cắt về lúc sự kiện kết thúc', () => {
    const window = saleWindow(ticketType({ saleEndAt: at('2027-02-01T00:00:00Z') }), event);

    expect(window.closesAt).toEqual(event.endAt);
  });

  it('cho phép bán trong lúc sự kiện diễn ra nếu nhà tổ chức đặt đóng bán như vậy', () => {
    const saleEndAt = at('2027-01-20T13:00:00Z');

    expect(saleWindow(ticketType({ saleEndAt }), event).closesAt).toEqual(saleEndAt);
  });
});

describe('saleState', () => {
  it('đang bán khi trong thời gian bán và còn vé', () => {
    expect(saleState(ticketType(), event, beforeEvent)).toBe('ON_SALE');
  });

  it('chưa mở bán khi chưa tới thời gian mở bán', () => {
    const type = ticketType({ saleStartAt: at('2027-01-12T00:00:00Z') });

    expect(saleState(type, event, beforeEvent)).toBe('NOT_STARTED');
  });

  it('mở bán đúng vào thời điểm mở bán', () => {
    const saleStartAt = at('2027-01-12T00:00:00Z');

    expect(saleState(ticketType({ saleStartAt }), event, saleStartAt)).toBe('ON_SALE');
  });

  it('đã đóng bán từ lúc sự kiện bắt đầu nếu không đặt thời gian đóng bán', () => {
    expect(saleState(ticketType(), event, event.startAt)).toBe('ENDED');
  });

  it('đã đóng bán khi qua thời gian đóng bán', () => {
    const type = ticketType({ saleEndAt: at('2027-01-05T00:00:00Z') });

    expect(saleState(type, event, beforeEvent)).toBe('ENDED');
  });

  it('hết vé khi đang trong thời gian bán mà không còn vé', () => {
    expect(saleState(ticketType({ available: 0 }), event, beforeEvent)).toBe('SOLD_OUT');
  });

  it('đã đóng bán được ưu tiên hơn hết vé', () => {
    expect(saleState(ticketType({ available: 0 }), event, event.startAt)).toBe('ENDED');
  });
});
