import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Alert, Button, Card, Flex, Input, Result, Typography } from 'antd'
import { Link, useNavigate, useParams } from 'react-router'
import { checkInTicket, getOrganizerEvent, organizerEventKeys } from '../../api/organizer-events.js'
import { paths } from '../../auth/access.js'
import PageSpin from '../../components/PageSpin.jsx'
import { formatDateTime } from '../../utils/datetime.js'

const CAMERA_ELEMENT_ID = 'check-in-camera'

function cameraErrorMessage(error) {
  const name = error?.name ?? ''
  const detail = String(error?.message ?? error ?? '').toLowerCase()
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || detail.includes('permission')) {
    return 'Trình duyệt chưa được cấp quyền dùng camera. Hãy cho phép quyền camera rồi thử lại.'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || detail.includes('notfound') || detail.includes('no camera')) {
    return 'Không tìm thấy camera trên thiết bị này. Bạn có thể nhập mã vé bằng tay bên dưới.'
  }
  if (name === 'NotReadableError' || detail.includes('in use') || detail.includes('could not start video')) {
    return 'Không mở được camera. Có thể ứng dụng khác đang dùng camera; hãy đóng ứng dụng đó rồi thử lại.'
  }
  return 'Không mở được camera. Hãy kiểm tra quyền truy cập camera hoặc nhập mã vé bằng tay bên dưới.'
}

function resultFromError(code, error) {
  if (error?.code === 'ALREADY_CHECKED_IN') {
    return { kind: 'already', code, checkedInAt: error.checkedInAt }
  }
  if (error?.code === 'TICKET_WRONG_EVENT') {
    return { kind: 'wrong-event', code, message: error.message }
  }
  if (error?.code === 'TICKET_NOT_FOUND') {
    return { kind: 'not-found', code, message: error.message }
  }
  return { kind: 'error', code, message: error?.message ?? 'Đã có lỗi xảy ra, vui lòng thử lại.' }
}

function CodeLine({ code }) {
  return (
    <span>
      Mã vé: <Typography.Text code>{code}</Typography.Text>
    </span>
  )
}

export function CheckInResult({ result }) {
  if (!result) return null

  if (result.kind === 'empty') {
    return <Alert type="warning" showIcon title="Vui lòng nhập mã vé." />
  }

  if (result.kind === 'valid') {
    const { ticket } = result
    return (
      <Alert
        type="success"
        showIcon
        title="Hợp lệ — đã check-in"
        description={
          <Flex vertical gap={4}>
            <CodeLine code={ticket.code} />
            <span>Hạng vé: {ticket.ticketType.name}</span>
            <span>Thời điểm: {formatDateTime(ticket.checkedInAt)}</span>
          </Flex>
        }
      />
    )
  }

  if (result.kind === 'already') {
    return (
      <Alert
        type="warning"
        showIcon
        title="Vé đã được check-in trước đó"
        description={
          <Flex vertical gap={4}>
            <CodeLine code={result.code} />
            <span>Thời điểm check-in: {formatDateTime(result.checkedInAt)}</span>
          </Flex>
        }
      />
    )
  }

  if (result.kind === 'wrong-event') {
    return (
      <Alert
        type="error"
        showIcon
        title="Vé không thuộc sự kiện này"
        description={
          <Flex vertical gap={4}>
            <CodeLine code={result.code} />
            <span>{result.message}</span>
          </Flex>
        }
      />
    )
  }

  if (result.kind === 'not-found') {
    return (
      <Alert
        type="error"
        showIcon
        title="Mã vé không tồn tại"
        description={
          <Flex vertical gap={4}>
            <CodeLine code={result.code} />
            <span>{result.message}</span>
          </Flex>
        }
      />
    )
  }

  return <Alert type="error" showIcon title="Không check-in được" description={result.message} />
}

export default function CheckIn() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [manualCode, setManualCode] = useState('')
  const [result, setResult] = useState(null)
  const [cameraOn, setCameraOn] = useState(false)
  const [cameraStarting, setCameraStarting] = useState(false)
  const [cameraError, setCameraError] = useState(null)
  const scannerRef = useRef(null)
  const submittingRef = useRef(false)
  const mountedRef = useRef(true)

  const { data: event, isPending, error, refetch } = useQuery({
    queryKey: organizerEventKeys.detail(id),
    queryFn: () => getOrganizerEvent(id),
  })

  const checkIn = useMutation({
    mutationFn: (code) => checkInTicket(id, code),
  })

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      const scanner = scannerRef.current
      scannerRef.current = null
      if (!scanner) return
      if (scanner.isScanning) {
        scanner
          .stop()
          .catch(() => {})
          .finally(() => {
            try {
              scanner.clear()
            } catch {
              // Trình quét có thể đã được dọn.
            }
          })
      } else {
        try {
          scanner.clear()
        } catch {
          // Trình quét có thể đã được dọn.
        }
      }
    }
  }, [])

  function startCheckIn(code) {
    setResult(null)
    checkIn.mutate(code, {
      onSuccess: (ticket) => {
        if (mountedRef.current) setResult({ kind: 'valid', code, ticket })
      },
      onError: (requestError) => {
        if (mountedRef.current) setResult(resultFromError(code, requestError))
      },
      onSettled: () => {
        submittingRef.current = false
      },
    })
  }

  async function stopCamera() {
    const scanner = scannerRef.current
    scannerRef.current = null
    if (scanner) {
      try {
        if (scanner.isScanning) await scanner.stop()
        scanner.clear()
      } catch {
        // Camera có thể đã tắt hoặc trình quét đã được dọn.
      }
    }
    if (mountedRef.current) setCameraOn(false)
  }

  async function handleDecoded(decodedText) {
    if (submittingRef.current) return
    submittingRef.current = true

    const code = decodedText.trim()
    await stopCamera()
    if (!mountedRef.current) return
    if (!code) {
      submittingRef.current = false
      setResult({ kind: 'empty' })
      return
    }
    startCheckIn(code)
  }

  async function startCamera() {
    if (cameraStarting || cameraOn) return
    setCameraError(null)

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Trình duyệt không hỗ trợ camera, hoặc trang không chạy trên HTTPS/localhost. Hãy nhập mã vé bằng tay bên dưới.',
      )
      return
    }

    setCameraStarting(true)
    let scanner = null
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode')
      if (!mountedRef.current) return

      scanner = new Html5Qrcode(CAMERA_ELEMENT_ID, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        useBarCodeDetectorIfSupported: true,
        verbose: false,
      })
      scannerRef.current = scanner

      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          aspectRatio: 1,
          qrbox: (width, height) => {
            const size = Math.floor(Math.min(width, height) * 0.7)
            return { width: size, height: size }
          },
        },
        (decodedText) => {
          handleDecoded(decodedText)
        },
        () => {},
      )

      if (!mountedRef.current) {
        await scanner.stop().catch(() => {})
        try {
          scanner.clear()
        } catch {
          // Trình quét có thể đã được dọn.
        }
        return
      }
      setCameraOn(true)
    } catch (scanError) {
      if (scannerRef.current === scanner) scannerRef.current = null
      if (scanner) {
        try {
          if (scanner.isScanning) await scanner.stop()
          scanner.clear()
        } catch {
          // Trình quét có thể chưa kịp khởi tạo xong.
        }
      }
      if (mountedRef.current) {
        setCameraOn(false)
        setCameraError(cameraErrorMessage(scanError))
      }
    } finally {
      if (mountedRef.current) setCameraStarting(false)
    }
  }

  function handleManualSubmit(submitEvent) {
    submitEvent.preventDefault()
    if (submittingRef.current || checkIn.isPending) return

    const code = manualCode.trim()
    if (!code) {
      setResult({ kind: 'empty' })
      return
    }
    submittingRef.current = true
    startCheckIn(code)
  }

  if (isPending) return <PageSpin />

  if (error) {
    const missing = error.status === 404
    return (
      <Result
        status={missing ? '404' : 'error'}
        title={missing ? 'Không tìm thấy sự kiện' : 'Không tải được sự kiện'}
        subTitle={missing ? 'Sự kiện này không tồn tại hoặc không thuộc về bạn.' : error.message}
        extra={
          <Flex gap="small">
            {!missing && (
              <Button type="primary" onClick={() => refetch()}>
                Thử lại
              </Button>
            )}
            <Button type={missing ? 'primary' : 'default'} onClick={() => navigate(paths.organizerEvents)}>
              Về danh sách sự kiện
            </Button>
          </Flex>
        }
      />
    )
  }

  return (
    <Flex vertical gap="middle" style={{ maxWidth: 760 }}>
      <div>
        <Link to={paths.organizerEvent(id)}>← {event.title}</Link>
        <Typography.Title level={2} style={{ margin: '8px 0' }}>
          Check-in bằng mã QR
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
          Quét mã QR trên vé của người tham dự hoặc nhập mã vé bằng tay. Mỗi vé chỉ check-in được một lần.
        </Typography.Paragraph>
      </div>

      <Card title="Quét bằng camera">
        <Flex vertical gap="small">
          {cameraError && <Alert type="warning" showIcon title="Không dùng được camera" description={cameraError} />}
          <Typography.Text type="secondary">
            {cameraOn
              ? 'Đưa mã QR trên vé vào khung hình. Camera tự dừng sau khi đọc được mã.'
              : 'Bật camera và đưa mã QR trên vé vào khung hình. Trên điện thoại cần mở trang bằng HTTPS và cho phép quyền camera.'}
          </Typography.Text>
          <div id={CAMERA_ELEMENT_ID} style={{ width: '100%', maxWidth: 420 }} />
          {cameraOn ? (
            <Button onClick={stopCamera} style={{ alignSelf: 'flex-start' }}>
              Tắt camera
            </Button>
          ) : (
            <Button type="primary" onClick={startCamera} loading={cameraStarting} style={{ alignSelf: 'flex-start' }}>
              {cameraStarting ? 'Đang mở camera...' : 'Bật camera'}
            </Button>
          )}
        </Flex>
      </Card>

      <Card title="Nhập mã vé bằng tay">
        <form onSubmit={handleManualSubmit}>
          <Flex gap="small" wrap>
            <Input
              id="manual-ticket-code"
              aria-label="Mã vé"
              placeholder="Dán hoặc nhập mã vé trên vé"
              value={manualCode}
              onChange={(changeEvent) => setManualCode(changeEvent.target.value)}
              disabled={checkIn.isPending}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={100}
              allowClear
              style={{ flex: '1 1 260px' }}
            />
            <Button type="primary" htmlType="submit" loading={checkIn.isPending}>
              Check-in
            </Button>
          </Flex>
        </form>
        <Typography.Paragraph type="secondary" style={{ margin: '8px 0 0' }}>
          Mã vé là chuỗi 32 ký tự in trên vé, không phân biệt chữ hoa hay chữ thường.
        </Typography.Paragraph>
      </Card>

      <div aria-live="polite">
        <CheckInResult result={result} />
      </div>
    </Flex>
  )
}
