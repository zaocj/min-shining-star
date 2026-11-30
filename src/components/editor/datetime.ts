export const TIMEZONE_OPTIONS = [
  { value: 'Asia/Shanghai', label: '中国标准时间 (UTC+8)' },
  { value: 'Asia/Tokyo', label: '东京 (Asia/Tokyo)' },
  { value: 'Asia/Singapore', label: '新加坡 (Asia/Singapore)' },
  { value: 'Australia/Sydney', label: '悉尼 (Australia/Sydney)' },
  { value: 'Europe/London', label: '伦敦 (Europe/London)' },
  { value: 'Europe/Paris', label: '巴黎 (Europe/Paris)' },
  { value: 'America/New_York', label: '纽约 (America/New_York)' },
  { value: 'America/Los_Angeles', label: '洛杉矶 (America/Los_Angeles)' },
] as const;

/** 将 ISO 字符串按指定时区拆分为 date (YYYY-MM-DD) 与 time (HH:mm)。 */
export function splitIsoInTimezone(iso: string, timeZone: string): { date: string; time: string } {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return { date: '2027-05-20', time: '11:30' };
  }
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(parsed);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
    const hour = get('hour') === '24' ? '00' : get('hour');
    return {
      date: `${get('year')}-${get('month')}-${get('day')}`,
      time: `${hour}:${get('minute')}`,
    };
  } catch {
    return { date: '2027-05-20', time: '11:30' };
  }
}

/** 计算给定日期时间在指定 IANA 时区下的数值偏移（如 +08:00、-07:00）。 */
function resolveOffset(dateStr: string, timeStr: string, timeZone: string): string {
  try {
    const probe = new Date(`${dateStr}T${timeStr}:00Z`);
    if (Number.isNaN(probe.getTime())) return '+08:00';
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'longOffset',
    }).formatToParts(probe);
    const tzName = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT+08:00';
    if (tzName === 'GMT' || tzName === 'UTC') return '+00:00';
    const match = tzName.match(/GMT([+-]\d{2}:\d{2})/);
    return match ? match[1] : '+08:00';
  } catch {
    return '+08:00';
  }
}

/** 将 YYYY-MM-DD 与 HH:mm 按指定时区拼装成带偏移量的 ISO-8601 字符串。 */
export function combineIsoInTimezone(dateStr: string, timeStr: string, timeZone: string): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : '2027-05-20';
  const safeTime = /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '11:30';
  const offset = resolveOffset(safeDate, safeTime, timeZone);
  return `${safeDate}T${safeTime}:00${offset}`;
}
