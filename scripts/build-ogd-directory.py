"""Build a sanitized, provenance-tagged JSON directory from the uploaded
Open Government Data India Blood Bank Directory spreadsheet (Sep 2015 CSV export).

HONESTY & SAFETY RULES:
- Never invents blood banks, phone numbers, emails, addresses, hours, or stock.
- Drops exact/near-exact duplicates while keeping the richer record.
- Rejects invalid, swapped, or mismatched GPS coordinates.
- Tags Karnataka rows lacking exact GPS with official district HQ coordinates
  marked explicitly as `locationPrecision: "district_approx"`.
- Leaves non-Karnataka rows lacking valid GPS as `lat: null, lng: null`
  (`locationPrecision: "none"`) so they are never placed falsely on a map.
- Writes `src/lib/db/data/ogd-blood-banks.json` (server-only) and
  `data/karnataka-centres.csv` (for optional Supabase import review).
"""

from __future__ import annotations

import csv
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_RAW_CSV = Path(
    r"C:\Users\Gotham Preetham\.gemini\antigravity\brain\e6ff7533-e78a-4bff-ac91-246b4621d026\scratch\blood_bank_raw.csv"
)
OUT_JSON = ROOT / "src" / "lib" / "db" / "data" / "ogd-blood-banks.json"
OUT_KA_CSV = ROOT / "data" / "karnataka-centres.csv"

STATE_FIXES = {
    "lakshdweep": "Lakshadweep",
    "andaman and nicobar islands": "Andaman and Nicobar Islands",
    "dadra and nagar haveli": "Dadra and Nagar Haveli",
    "daman and diu": "Daman and Diu",
    "jammu and kashmir": "Jammu and Kashmir",
    "orissa": "Odisha",
    "pondicherry": "Puducherry",
    "uttaranchal": "Uttarakhand",
}

# Official 31 Karnataka districts + headquarters coordinates
KA_DISTRICTS: dict[str, tuple[float, float]] = {
    "Bagalkote": (16.1691, 75.6615),
    "Ballari": (15.1394, 76.9214),
    "Belagavi": (15.8497, 74.4977),
    "Bengaluru Rural": (13.2466, 77.7118),
    "Bengaluru Urban": (12.9716, 77.5946),
    "Bidar": (17.9104, 77.5199),
    "Chamarajanagara": (11.9261, 76.9437),
    "Chikkaballapura": (13.4355, 77.7315),
    "Chikkamagaluru": (13.3161, 75.7720),
    "Chitradurga": (14.2251, 76.3980),
    "Dakshina Kannada": (12.9141, 74.8560),
    "Davanagere": (14.4644, 75.9218),
    "Dharwad": (15.4589, 75.0078),
    "Gadag": (15.4315, 75.6355),
    "Hassan": (13.0033, 76.1004),
    "Haveri": (14.7951, 75.3991),
    "Kalaburagi": (17.3297, 76.8343),
    "Kodagu": (12.4244, 75.7382),
    "Kolar": (13.1367, 78.1292),
    "Koppal": (15.3547, 76.1548),
    "Mandya": (12.5218, 76.8951),
    "Mysuru": (12.2958, 76.6394),
    "Raichur": (16.2120, 77.3439),
    "Ramanagara": (12.7150, 77.2813),
    "Shivamogga": (13.9299, 75.5681),
    "Tumakuru": (13.3379, 77.1173),
    "Udupi": (13.3409, 74.7421),
    "Uttara Kannada": (14.8136, 74.1290),
    "Vijayanagara": (15.2689, 76.3909),
    "Vijayapura": (16.8302, 75.7100),
    "Yadgir": (16.7701, 77.1376),
}

KA_ALIASES: dict[str, str] = {
    "bagalkot": "Bagalkote",
    "bagalkote": "Bagalkote",
    "jamkhandi": "Bagalkote",
    "mudhol": "Bagalkote",
    "ballari": "Ballari",
    "bellary": "Ballari",
    "belgaum": "Belagavi",
    "belagavi": "Belagavi",
    "chikkodi": "Belagavi",
    "gokak": "Belagavi",
    "bangalore rural": "Bengaluru Rural",
    "bengaluru rural": "Bengaluru Rural",
    "nelamangala": "Bengaluru Rural",
    "hosakote": "Bengaluru Rural",
    "doddaballapura": "Bengaluru Rural",
    "bangalore": "Bengaluru Urban",
    "bengaluru": "Bengaluru Urban",
    "bengaluru urban": "Bengaluru Urban",
    "malleshwaram": "Bengaluru Urban",
    "kengeri": "Bengaluru Urban",
    "anekal taluk": "Bengaluru Urban",
    "bidar": "Bidar",
    "chamarajanagar": "Chamarajanagara",
    "chamarajanagara": "Chamarajanagara",
    "chikkaballapur": "Chikkaballapura",
    "chikkaballapura": "Chikkaballapura",
    "chikkamagaluru": "Chikkamagaluru",
    "chikmagalur": "Chikkamagaluru",
    "sringeri": "Chikkamagaluru",
    "chitradurga": "Chitradurga",
    "dakshina kannada": "Dakshina Kannada",
    "mangalore": "Dakshina Kannada",
    "mangaluru": "Dakshina Kannada",
    "puttur": "Dakshina Kannada",
    "sullia": "Dakshina Kannada",
    "belthangady": "Dakshina Kannada",
    "davangere": "Davanagere",
    "davanagere": "Davanagere",
    "dharwad": "Dharwad",
    "hubli": "Dharwad",
    "hubballi": "Dharwad",
    "gadag": "Gadag",
    "hassan": "Hassan",
    "haveri": "Haveri",
    "gulbarga": "Kalaburagi",
    "kalaburagi": "Kalaburagi",
    "kodagu": "Kodagu",
    "madikeri": "Kodagu",
    "coorg": "Kodagu",
    "kolar": "Kolar",
    "koppal": "Koppal",
    "mandya": "Mandya",
    "mysore": "Mysuru",
    "mysuru": "Mysuru",
    "raichur": "Raichur",
    "hutti": "Raichur",
    "sindhanur": "Raichur",
    "ramanagara": "Ramanagara",
    "ramanagar": "Ramanagara",
    "shimoga": "Shivamogga",
    "shivamogga": "Shivamogga",
    "bhadravati": "Shivamogga",
    "bhadravathi": "Shivamogga",
    "tumkur": "Tumakuru",
    "tumakuru": "Tumakuru",
    "udupi": "Udupi",
    "manipal": "Udupi",
    "uttara kannada": "Uttara Kannada",
    "north kanara": "Uttara Kannada",
    "karwar": "Uttara Kannada",
    "kumta": "Uttara Kannada",
    "sirsi": "Uttara Kannada",
    "hospet": "Vijayanagara",
    "hosapete": "Vijayanagara",
    "vijayanagara": "Vijayanagara",
    "bijapur": "Vijayapura",
    "vijayapura": "Vijayapura",
    "yadgir": "Yadgir",
    "yadgiri": "Yadgir",
    "yadigiri": "Yadgir",
}

# Verified row-specific district corrections found during CSV inspection
KA_ROW_DISTRICT_OVERRIDES: dict[str, str] = {
    "861": "Kolar",            # General Hospital, Robertson Peth, KGF (563122)
    "912": "Dharwad",          # Hubli Lions Blood Bank (580029)
    "913": "Bengaluru Urban",  # Bangalore Lions Service Trust (city=Bengaluru, coords=12.991,77.595)
    "944": "Yadgir",           # Railway Hospital Blood Bank (city=Yadigiri)
    "990": "Hassan",           # Manjunath Orthoaedic & Trauma Centre, K.R. Puram (573201)
    "1003": "Bagalkote",       # Ramanagoudar Hospital, Mudhol (587313)
}


def clean(val: str) -> str:
    s = (val or "").strip()
    if s.upper() in ("", "NA", "N/A", "NULL", "NONE", "-", "."):
        return ""
    return " ".join(s.split())


def clean_pincode(val: str) -> str:
    s = clean(val)
    if not s:
        return ""
    digits = re.sub(r"\D", "", s)
    return digits if len(digits) == 6 else ""


def clean_state(val: str) -> str:
    s = clean(val)
    low = s.lower()
    if low in STATE_FIXES:
        return STATE_FIXES[low]
    return s


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(h)))


def resolve_ka_district(row_id: str, raw_dist: str, raw_city: str, addr: str, pin: str) -> str:
    if row_id in KA_ROW_DISTRICT_OVERRIDES:
        return KA_ROW_DISTRICT_OVERRIDES[row_id]
    # Prefer city when district is generic/older mismatched label for towns moved to new districts
    city_key = raw_city.lower()
    dist_key = raw_dist.lower()
    if city_key in ("hospet", "hosapete"):
        return "Vijayanagara"
    if dist_key in KA_ALIASES:
        return KA_ALIASES[dist_key]
    if city_key in KA_ALIASES:
        return KA_ALIASES[city_key]
    addr_low = addr.lower()
    for alias, canon in KA_ALIASES.items():
        if len(alias) >= 5 and alias in addr_low:
            return canon
    if pin.startswith("560"):
        return "Bengaluru Urban"
    return raw_dist or raw_city or "Unspecified"


def infer_type(name: str, raw_cat: str) -> str:
    n = name.lower()
    c = raw_cat.lower()
    if "blood bank" in n and "hospital" not in n and "medical college" not in n:
        return "blood_bank"
    if any(k in n for k in ("hospital", "medical college", "clinic", "nursing home", "infirmary", "institute")):
        return "hospital"
    if "storage" in c:
        return "blood_bank"
    return "blood_bank"


def parse_coords(lat_raw: str, lng_raw: str) -> tuple[float, float] | None:
    la_s, lo_s = clean(lat_raw), clean(lng_raw)
    if not la_s or not lo_s:
        return None
    try:
        la, lo = float(la_s), float(lo_s)
    except ValueError:
        return None
    if not (math.isfinite(la) and math.isfinite(lo)):
        return None
    if abs(la - lo) < 1e-4:
        return None
    if not (6.0 <= la <= 37.5 and 68.0 <= lo <= 97.5):
        return None
    return (round(la, 6), round(lo, 6))


def richness_score(entry: dict) -> int:
    score = 0
    for k in ("address", "pincode", "phone", "helpline", "email", "website", "category", "hours"):
        if entry.get(k):
            score += 1
    if entry.get("locationPrecision") == "source":
        score += 3
    return score


def main() -> None:
    with DEFAULT_RAW_CSV.open("r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))

    raw_count = len(rows)
    bad_coords_dropped = 0
    ka_coord_mismatches = 0
    seen: dict[tuple[str, ...], dict] = {}
    duplicates_dropped = 0

    for row in rows:
        row_id = clean(row.get("id", ""))
        state = clean_state(row.get("state", ""))
        raw_city = clean(row.get("city", ""))
        raw_dist = clean(row.get("district", ""))
        name = clean(row.get("h_name", ""))
        address = clean(row.get("address", ""))
        pincode = clean_pincode(row.get("pincode", ""))
        phone = clean(row.get("contact", ""))
        helpline = clean(row.get("helpline", ""))
        email = clean(row.get("email", ""))
        website = clean(row.get("website", ""))
        category = clean(row.get("category", ""))
        hours = clean(row.get("service_time", ""))

        if not name or not state:
            continue

        is_ka = state.lower() == "karnataka"
        if is_ka:
            district = resolve_ka_district(row_id, raw_dist, raw_city, address, pincode)
            city = raw_city or (district if district in KA_DISTRICTS else "")
        else:
            district = raw_dist or raw_city or state
            city = raw_city or raw_dist or state

        coords = parse_coords(row.get("latitude", ""), row.get("longitude", ""))
        had_raw_coords = bool(clean(row.get("latitude", "")) and clean(row.get("longitude", "")))
        if had_raw_coords and coords is None:
            bad_coords_dropped += 1

        lat: float | None = None
        lng: float | None = None
        precision = "none"

        if coords is not None:
            la, lo = coords
            if is_ka and district in KA_DISTRICTS:
                hq_lat, hq_lng = KA_DISTRICTS[district]
                if not (11.4 <= la <= 18.6 and 74.0 <= lo <= 78.7):
                    bad_coords_dropped += 1
                    lat, lng, precision = hq_lat, hq_lng, "district_approx"
                elif haversine_km(la, lo, hq_lat, hq_lng) > 120:
                    ka_coord_mismatches += 1
                    lat, lng, precision = hq_lat, hq_lng, "district_approx"
                else:
                    lat, lng, precision = la, lo, "source"
            else:
                lat, lng, precision = la, lo, "source"
        elif is_ka and district in KA_DISTRICTS:
            lat, lng = KA_DISTRICTS[district]
            precision = "district_approx"

        entry = {
            "id": f"ogd_{row_id}",
            "state": state,
            "district": district,
            "city": city,
            "name": name,
            "address": address,
            "pincode": pincode,
            "phone": phone,
            "helpline": helpline,
            "email": email,
            "website": website,
            "category": category,
            "type": infer_type(name, category),
            "hours": hours,
            "lat": lat,
            "lng": lng,
            "locationPrecision": precision,
        }

        # Include state, district, city, normalized name, and address (or pincode)
        # so distinct "District Hospital" / "Sadar Hospital" rows in different towns are NEVER merged.
        norm_name = re.sub(r"[^a-z0-9]+", "", name.lower())
        norm_addr = re.sub(r"[^a-z0-9]+", "", address.lower())[:40]
        dedup_key = (
            state.lower(),
            district.lower(),
            city.lower(),
            norm_name,
            norm_addr or pincode or (row_id if not city and not district else ""),
        )
        if dedup_key in seen:
            duplicates_dropped += 1
            if richness_score(entry) > richness_score(seen[dedup_key]):
                seen[dedup_key] = entry
        else:
            seen[dedup_key] = entry

    entries = sorted(
        seen.values(),
        key=lambda e: (e["state"].lower(), e["district"].lower(), e["name"].lower()),
    )

    state_counts: dict[str, int] = {}
    ka_districts_covered: dict[str, int] = {}
    exact_gps = 0
    approx_gps = 0
    no_gps = 0
    for e in entries:
        state_counts[e["state"]] = state_counts.get(e["state"], 0) + 1
        if e["state"] == "Karnataka":
            ka_districts_covered[e["district"]] = ka_districts_covered.get(e["district"], 0) + 1
        if e["locationPrecision"] == "source":
            exact_gps += 1
        elif e["locationPrecision"] == "district_approx":
            approx_gps += 1
        else:
            no_gps += 1

    payload = {
        "sourceMeta": {
            "name": "Open Government Data India — Blood Bank Directory (Sep 2015)",
            "snapshotDate": "2015-09",
            "sourceFile": "Blood_bank_updated-sep_2015.xls",
            "livePortalUrl": "https://eraktkosh.mohfw.gov.in/eraktkoshPortal/",
            "rawRowCount": raw_count,
            "duplicatesDropped": duplicates_dropped,
            "badCoordsDropped": bad_coords_dropped,
            "kaCoordMismatchesReplacedWithApprox": ka_coord_mismatches,
            "retainedCount": len(entries),
            "statesCount": len(state_counts),
            "exactGpsCount": exact_gps,
            "districtApproxCount": approx_gps,
            "missingGpsCount": no_gps,
        },
        "states": [
            {"name": s, "count": state_counts[s]}
            for s in sorted(state_counts.keys())
        ],
        "centres": entries,
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    with OUT_JSON.open("w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    # Write Karnataka CSV for optional Supabase import review (scripts/import-karnataka-centres.ts)
    OUT_KA_CSV.parent.mkdir(parents=True, exist_ok=True)
    ka_entries = [e for e in entries if e["state"] == "Karnataka"]
    with OUT_KA_CSV.open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow([
            "legal_name",
            "type",
            "registration_number",
            "district",
            "city",
            "locality",
            "address",
            "contact_phone",
            "contact_email",
            "hours",
            "lat",
            "lng",
            "source_name",
            "source_url",
        ])
        for e in ka_entries:
            addr_parts = [p for p in (e["address"], e["pincode"]) if p]
            writer.writerow([
                e["name"],
                e["type"],
                f"OGD-2015-{e['id'].removeprefix('ogd_')}",
                e["district"],
                e["city"] or e["district"],
                e["city"] or e["district"],
                ", ".join(addr_parts) if addr_parts else f"{e['district']}, Karnataka",
                e["phone"] or e["helpline"] or "Not listed in source",
                e["email"],
                e["hours"] or "Not listed in source",
                e["lat"] if e["lat"] is not None else "",
                e["lng"] if e["lng"] is not None else "",
                "Open Govt. Blood Bank Directory (Sep 2015)"
                + (" [approx. district centre]" if e["locationPrecision"] == "district_approx" else ""),
                "https://eraktkosh.mohfw.gov.in/eraktkoshPortal/",
            ])

    print("JSON:", OUT_JSON, f"({OUT_JSON.stat().st_size:,} bytes)")
    print("KA CSV:", OUT_KA_CSV, f"({OUT_KA_CSV.stat().st_size:,} bytes)")
    print("Meta:", json.dumps(payload["sourceMeta"], indent=2))
    print(f"Karnataka districts covered: {len(ka_districts_covered)}/31")
    missing = sorted(set(KA_DISTRICTS.keys()) - set(ka_districts_covered.keys()))
    print("Karnataka districts missing from Sep 2015 file:", missing)
    print("KA per district:", json.dumps(dict(sorted(ka_districts_covered.items())), indent=2))


if __name__ == "__main__":
    main()
