import { theme } from 'antd'

// Ảnh bìa sự kiện với chiều cao cố định; sự kiện không có ảnh thì hiện một khối màu trung tính.
export default function EventBanner({ src, alt, height, rounded = false }) {
  const { token } = theme.useToken()
  const style = {
    display: 'block',
    width: '100%',
    height,
    objectFit: 'cover',
    borderRadius: rounded ? token.borderRadiusLG : undefined,
  }

  if (!src) {
    return <div role="img" aria-label={alt} style={{ ...style, background: token.colorFillSecondary }} />
  }
  return <img src={src} alt={alt} loading="lazy" style={style} />
}
