import { Card, Flex, Typography } from 'antd'

// Khung chung cho trang đăng nhập và đăng ký.
export default function AuthCard({ title, children, footer }) {
  return (
    <Flex justify="center" style={{ paddingBlock: 32 }}>
      <Card style={{ width: '100%', maxWidth: 420 }}>
        <Typography.Title level={3} style={{ marginTop: 0 }}>
          {title}
        </Typography.Title>
        {children}
        <Typography.Paragraph type="secondary" style={{ marginBottom: 0, textAlign: 'center' }}>
          {footer}
        </Typography.Paragraph>
      </Card>
    </Flex>
  )
}
