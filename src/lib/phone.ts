// Phone helpers: E.164 normalisation for imports, display formatting, and the lead's
// market and time zone from the North American area code (used for local calling hours).

import { parsePhoneNumberFromString } from "libphonenumber-js/min"

/** Normalises any common way of writing a phone number to E.164, or null when it isn't valid. */
export function normalizePhone(raw: unknown, defaultCountry: "US" | "CA" = "US"): string | null {
  if (raw === null || raw === undefined) return null
  let text = String(raw).trim()
  if (!text) return null
  // Excel turns long numbers into floats ("16175550101.0") or scientific notation.
  if (/^\d+(\.0+)?$/.test(text)) text = text.replace(/\.0+$/, "")
  else if (/^\d(\.\d+)?e\+\d+$/i.test(text)) text = Number(text).toFixed(0)
  // "00" international prefix.
  if (text.startsWith("00")) text = `+${text.slice(2)}`
  const digits = text.replace(/\D/g, "")
  if (!text.startsWith("+") && digits.length === 11 && digits.startsWith("1")) text = `+${digits}`
  const parsed = parsePhoneNumberFromString(text, defaultCountry)
  if (!parsed || !parsed.isPossible()) return null
  const e164 = parsed.number
  return /^\+[1-9][0-9]{6,14}$/.test(e164) ? e164 : null
}

/** "+1 (617) 555-0101" for North American numbers, the international format otherwise. */
export function formatPhone(e164: string | null | undefined) {
  if (!e164) return ""
  if (e164.startsWith("+1") && e164.length === 12) {
    const d = e164.slice(2)
    return `+1 (${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
  }
  return parsePhoneNumberFromString(e164)?.formatInternational() ?? e164
}

// Area codes by IANA time zone. Where an area code straddles a zone line, the zone covering
// most of its population is used.
const ZONES: Record<string, string> = {
  "America/New_York":
    "201 202 203 207 212 215 216 220 223 227 229 231 234 239 240 248 252 260 267 269 272 276 283 301 302 304 305 313 315 317 321 326 329 330 332 336 339 347 351 352 363 380 386 401 404 407 410 412 413 419 423 434 436 440 443 445 448 463 470 472 475 478 484 502 508 513 516 517 518 540 551 561 567 570 571 574 582 585 586 603 606 607 609 610 614 616 617 631 640 646 656 667 678 679 680 681 686 689 703 704 706 716 717 718 724 727 732 734 740 743 754 757 762 765 770 771 772 774 781 786 802 803 804 810 812 813 814 821 826 828 835 838 839 843 845 848 850 854 856 857 859 860 862 863 864 865 878 904 906 908 910 912 914 917 919 929 930 934 937 941 943 947 948 954 959 973 978 980 984 989",
  "America/Chicago":
    "205 210 214 217 218 219 224 225 228 251 254 256 262 270 274 281 309 312 314 316 318 319 320 325 327 331 334 337 346 353 361 364 402 405 409 414 417 430 432 447 464 469 479 501 504 507 512 515 531 534 539 557 563 572 573 580 601 605 608 612 615 618 620 629 630 636 641 651 659 660 662 682 701 708 712 713 715 726 730 731 737 763 769 773 779 785 806 815 816 817 830 832 847 861 870 872 901 903 913 918 920 931 936 938 940 945 952 956 972 975 979 985 308",
  "America/Denver": "303 307 385 406 435 505 575 719 720 801 915 970 983 208 986",
  "America/Phoenix": "480 520 602 623 928",
  "America/Los_Angeles":
    "206 209 213 253 279 310 323 341 350 360 369 408 415 424 425 442 458 503 509 510 530 541 559 562 564 619 626 628 650 657 661 669 702 707 714 725 747 760 775 805 818 820 831 840 858 909 916 925 949 951 971",
  "America/Anchorage": "907",
  "Pacific/Honolulu": "808",
  // Canada
  "America/Toronto":
    "226 249 263 289 343 354 365 367 382 416 418 437 438 450 468 514 519 548 579 581 613 647 683 705 742 753 807 819 873 905",
  "America/Winnipeg": "204 431 584",
  "America/Regina": "306 474 639",
  "America/Edmonton": "368 403 587 780 825",
  "America/Vancouver": "236 250 257 604 672 778",
  "America/Halifax": "782 902 428 506",
  "America/St_Johns": "709",
}

const CANADA = new Set(
  (
    ZONES["America/Toronto"] +
    " 204 431 584 306 474 639 368 403 587 780 825 236 250 257 604 672 778 782 902 428 506 709"
  ).split(" "),
)

const AREA_TZ = new Map<string, string>()
for (const [zone, codes] of Object.entries(ZONES)) for (const c of codes.split(" ")) if (!AREA_TZ.has(c)) AREA_TZ.set(c, zone)

/** Market and time zone from a North American number; nulls when unknown. */
export function areaInfo(e164: string | null | undefined): { market: "USA" | "Canada" | null; timezone: string | null } {
  if (!e164 || !e164.startsWith("+1") || e164.length !== 12) return { market: null, timezone: null }
  const area = e164.slice(2, 5)
  const timezone = AREA_TZ.get(area) ?? null
  if (!timezone) return { market: null, timezone: null }
  return { market: CANADA.has(area) ? "Canada" : "USA", timezone }
}

/** Calling window from PLAN.md: 8 am to 9 pm in the lead's local time. */
export function inCallingHours(timeZone: string | null | undefined, now: Date) {
  if (!timeZone) return true
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(now),
  )
  return hour >= 8 && hour < 21
}
