// Search destinations stay current without copying Amazon product images or prices.
export const amazonTrackingId = "twmedia-20";
export const amazonAffiliateDisclosure = "As an Amazon Associate I earn from qualifying purchases.";

export function amazonSearchUrl(search: string) {
  const url = new URL("https://www.amazon.com/s");
  url.searchParams.set("field-keywords", search);
  url.searchParams.set("tag", amazonTrackingId);
  return url.toString();
}

const categories = [
  { eyebrow: "Western boots", title: "Boots for the arena. And everywhere after.", body: "Explore men's and women's cowboy boots for your next western look.", search: "cowboy boots", accent: "#85452c" },
  { eyebrow: "Cowboy hats", title: "Find your next go-to hat.", body: "Browse felt and straw cowboy hats for rodeo nights and everyday wear.", search: "cowboy hats", accent: "#74552c" },
  { eyebrow: "Western clothing", title: "Dress for your kind of western.", body: "Shop pearl snaps, western shirts, denim, and everyday favorites.", search: "western clothing", accent: "#31576a" },
  { eyebrow: "Belts & buckles", title: "Finish the look.", body: "Explore western leather belts and buckles, from understated to statement.", search: "western belts and buckles", accent: "#765436" },
  { eyebrow: "Roping supplies", title: "Make time for another practice run.", body: "Browse team ropes, rope bags, and roping practice equipment.", search: "roping supplies", accent: "#526548" },
  { eyebrow: "Horse care", title: "The everyday essentials for your horse.", body: "Find grooming brushes, hoof picks, fly masks, and care supplies.", search: "horse grooming supplies", accent: "#386761" },
  { eyebrow: "Tack & riding gear", title: "Get ready to saddle up.", body: "Explore saddle pads, halters, lead ropes, and riding accessories.", search: "horse tack", accent: "#79513d" },
  { eyebrow: "Barn essentials", title: "Keep the barn stocked.", body: "Browse feed buckets, hay nets, stall forks, and tack storage.", search: "horse barn supplies", accent: "#52604b" },
  { eyebrow: "Ranch & fence supplies", title: "For the work between rodeos.", body: "Find fencing tools, work gloves, and everyday ranch supplies.", search: "ranch supplies", accent: "#795b32" }
];

export const amazonCategoryAds = categories.map(({ search, ...ad }) => ({
  ...ad,
  href: amazonSearchUrl(search)
}));
