// Kiểm thử chạy trên một cơ sở dữ liệu riêng (tên gốc + "_test") để không đụng dữ liệu dev.
export function toTestDatabaseUrl(databaseUrl) {
  const url = new URL(databaseUrl);
  url.pathname = `${url.pathname}_test`;
  return url.toString();
}
