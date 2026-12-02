import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Alert, Button, Col, DatePicker, Empty, Flex, Input, Pagination, Row, Skeleton, Typography } from 'antd'
import dayjs from 'dayjs'
import { useSearchParams } from 'react-router'
import { eventKeys, listEvents } from '../api/events.js'
import EventCard from '../components/EventCard.jsx'

const PAGE_SIZE = 12
const DATE_PARAM_FORMAT = 'YYYY-MM-DD'

// Bộ lọc nằm trên địa chỉ trang (?q=...&tu=...&den=...&trang=...) để nút Quay lại
// và việc chia sẻ đường link giữ nguyên kết quả đang xem.
function readFilters(params) {
  const date = (name) => {
    const raw = params.get(name) ?? ''
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
    const parsed = dayjs(raw)
    return parsed.isValid() ? parsed : null
  }
  const page = Number(params.get('trang'))
  return {
    q: (params.get('q') ?? '').trim().slice(0, 100),
    from: date('tu'),
    to: date('den'),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  }
}

export default function Home() {
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)

  const apiFilters = {
    q: filters.q,
    from: filters.from?.startOf('day').toISOString(),
    to: filters.to?.endOf('day').toISOString(),
    page: filters.page,
    pageSize: PAGE_SIZE,
  }

  const { data, isPending, isPlaceholderData, error, refetch } = useQuery({
    queryKey: eventKeys.list(apiFilters),
    queryFn: ({ signal }) => listEvents(apiFilters, { signal }),
    // Giữ kết quả cũ trên màn hình trong lúc tải trang mới, tránh nháy trắng.
    placeholderData: keepPreviousData,
  })

  // Đổi bộ lọc thì quay về trang 1; chỉ việc chuyển trang mới giữ số trang.
  function update(changes, { keepPage = false } = {}) {
    const next = new URLSearchParams(params)
    if (!keepPage) next.delete('trang')
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value)
      else next.delete(name)
    }
    setParams(next)
  }

  const hasFilters = Boolean(filters.q || filters.from || filters.to)

  return (
    <>
      <Typography.Title level={2}>Sự kiện sắp diễn ra</Typography.Title>

      <Flex gap="small" wrap style={{ marginBottom: 24 }}>
        <Input.Search
          key={filters.q}
          defaultValue={filters.q}
          placeholder="Tìm theo tên sự kiện hoặc địa điểm"
          aria-label="Tìm sự kiện"
          allowClear
          maxLength={100}
          onSearch={(value) => update({ q: value.trim() })}
          style={{ flex: '1 1 280px', maxWidth: 420 }}
        />
        <DatePicker.RangePicker
          value={[filters.from, filters.to]}
          format="DD/MM/YYYY"
          placeholder={['Từ ngày', 'Đến ngày']}
          aria-label="Lọc theo ngày diễn ra"
          allowEmpty={[true, true]}
          onChange={(range) =>
            update({ tu: range?.[0]?.format(DATE_PARAM_FORMAT), den: range?.[1]?.format(DATE_PARAM_FORMAT) })
          }
        />
      </Flex>

      {error ? (
        <Alert
          type="error"
          showIcon
          title="Không tải được danh sách sự kiện."
          description={error.message}
          action={<Button onClick={() => refetch()}>Thử lại</Button>}
        />
      ) : isPending ? (
        <Row gutter={[16, 16]}>
          {[1, 2, 3].map((key) => (
            <Col key={key} xs={24} sm={12} lg={8}>
              <Skeleton active paragraph={{ rows: 4 }} />
            </Col>
          ))}
        </Row>
      ) : data.events.length === 0 ? (
        <Empty
          description={
            hasFilters ? 'Không có sự kiện nào khớp với bộ lọc.' : 'Hiện chưa có sự kiện nào sắp diễn ra.'
          }
        >
          {hasFilters && <Button onClick={() => setParams({})}>Xoá bộ lọc</Button>}
        </Empty>
      ) : (
        <>
          <Row gutter={[16, 16]} style={{ opacity: isPlaceholderData ? 0.6 : 1 }}>
            {data.events.map((event) => (
              <Col key={event.id} xs={24} sm={12} lg={8}>
                <EventCard event={event} />
              </Col>
            ))}
          </Row>

          {data.total > PAGE_SIZE && (
            <Flex justify="center" style={{ marginTop: 24 }}>
              <Pagination
                current={data.page}
                pageSize={PAGE_SIZE}
                total={data.total}
                showSizeChanger={false}
                onChange={(page) => {
                  update({ trang: page > 1 ? String(page) : null }, { keepPage: true })
                  window.scrollTo({ top: 0 })
                }}
              />
            </Flex>
          )}
        </>
      )}
    </>
  )
}
