/** `Good morning`, `Good afternoon` or `Good evening` for a 0 to 23 hour. Nights read as evening. */
export function greetingForHour(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}
