"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQ_ITEMS = [
  {
    q: "How does BloodConnect's automatic expanding-radius search work?",
    a: "Once a hospital verifies a blood request, BloodConnect searches compatible, available registered donors within 5 km. If responses are insufficient, it automatically widens to 10 km and then 25 km, while also showing nearby blood banks as alternatives.",
  },
  {
    q: "Why must a hospital verify every patient blood request first?",
    a: "Hospital verification confirms the required blood group, blood component, units, and urgency before notifying voluntary donors. This reduces misinformation, duplicate forwards, and unnecessary donor travel.",
  },
  {
    q: "Why are blood group and blood component selected separately?",
    a: "Different components follow different compatibility rules — for example, Fresh Frozen Plasma (FFP) uses reverse ABO compatibility compared to Packed Red Blood Cells (PRBC). Final crossmatching always takes place at the hospital blood centre.",
  },
  {
    q: "Are donor locations or patient documents shown publicly?",
    a: "Never. Donor coordinates and phone numbers remain private until a donor explicitly accepts an invitation, and supporting medical documents are accessible only to the requester, assigned verified hospital, and administrators.",
  },
  {
    q: "Is the all-India directory showing live e-RaktKosh blood stock?",
    a: "No. Listings imported from the Open Government Data Sep 2015 snapshot are clearly labelled historic with stock marked unreported. Always confirm directly with the blood bank or check the official e-RaktKosh portal.",
  },
];

export function FaqAccordion() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <div className="divide-y divide-[#E5E7EB] overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white">
      {FAQ_ITEMS.map((item, idx) => {
        const open = openIdx === idx;
        return (
          <div key={item.q}>
            <button
              type="button"
              onClick={() => setOpenIdx(open ? null : idx)}
              aria-expanded={open}
              className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left text-[15px] font-bold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
            >
              <span>{item.q}</span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[#64748B] transition-transform ${
                  open ? "rotate-180 text-[#C8102E]" : ""
                }`}
                aria-hidden="true"
              />
            </button>
            {open && (
              <div className="px-6 pb-5 text-[14px] leading-relaxed text-[#475569]">
                {item.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
