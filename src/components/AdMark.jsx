// The mark on a referral link (utils/referrals.js). Marketing law wants it
// readable where the link is, so it is a word and not only a tooltip.
import React from "react";

export const AD_NOTE = "Ad link: SkinROI may get a share of the market's fee. The price is the same for you.";

export default function AdMark({ show = true, className = "" }) {
  if (!show) return null;
  return (
    <span title={AD_NOTE} className={`shrink-0 text-[10px] leading-none font-medium opacity-70 ${className}`}>Ad</span>
  );
}

// One line under a list that has such links in it.
export function AdNote({ show = true, className = "" }) {
  return show ? <p className={className}>{AD_NOTE}</p> : null;
}
