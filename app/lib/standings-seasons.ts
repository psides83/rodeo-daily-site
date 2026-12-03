// Use the site's time zone so season boundaries do not depend on the server or visitor.
export function standingsSeasons(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "numeric"
  }).formatToParts(date);
  const year = Number(parts.find((part) => part.type === "year")!.value);
  const month = Number(parts.find((part) => part.type === "month")!.value);
  const latestYear = month >= 10 ? year + 1 : year;

  return {
    defaultYear: String(year),
    years: Array.from({ length: latestYear - 2020 + 1 }, (_, index) => String(latestYear - index))
  };
}
