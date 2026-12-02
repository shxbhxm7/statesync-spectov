const formatter = new Intl.RelativeTimeFormat("en", {
  numeric: "auto",
  style: "short",
});

const TIME_UNITS = [
  { unit: "year", seconds: 31536000 },
  { unit: "month", seconds: 2592000 },
  { unit: "week", seconds: 604800 },
  { unit: "day", seconds: 86400 },
  { unit: "hour", seconds: 3600 },
  { unit: "minute", seconds: 60 },
];

export function formatRelativeTime(value) {
  if (value == null) return "Unknown";

  const timestamp = new Date(value).getTime();

  if (!Number.isFinite(timestamp)) {
    return "Unknown";
  }

  const difference = Math.round((timestamp - Date.now()) / 1000);

  for (const { unit, seconds } of TIME_UNITS) {
    if (Math.abs(difference) >= seconds) {
      return formatter.format(Math.trunc(difference / seconds), unit);
    }
  }

  return "Just now";
}
