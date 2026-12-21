// The site's box: a grey frame (theme.card) that carries the title row and
// any controls, around a darker inset (theme.inset, darker than the page) that
// holds the content. Two surfaces, no outlines.
//
//   <Panel theme={theme} title="Profit" aside={<PeriodPicker … />}>…</Panel>
//
// Without a title the frame is just a thin rim around the inset. `bodyClassName`
// replaces the inset's padding (e.g. "p-0" for a list that runs edge to edge).
import React from "react";

export const panelFrame = (theme = {}) => `rounded-xl p-1.5 ${theme.card}`;
export const panelInset = (theme = {}) => `rounded-lg ${theme.inset}`;

export default function Panel({
  theme, title, aside, children, className = "", bodyClassName = "p-4", as: Tag = "section", ...rest
}) {
  return (
    <Tag className={`min-w-0 flex flex-col ${panelFrame(theme)} ${className}`} {...rest}>
      {(title || aside) && (
        <div className="flex items-center justify-between gap-3 min-h-[32px] pl-3 pr-1.5 pb-1 pt-0.5">
          {title && <h2 className={`text-[13px] font-semibold ${theme.text}`}>{title}</h2>}
          {aside}
        </div>
      )}
      <div className={`flex-1 flex flex-col min-w-0 ${panelInset(theme)} ${bodyClassName}`}>
        {children}
      </div>
    </Tag>
  );
}
