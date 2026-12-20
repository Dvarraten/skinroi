// Account settings (account menu → Settings). Each setting is one switch row
// in a group; flipping it takes effect at once, so there is no Save button.
// Stored in this browser (hooks/useSettings.js).
import React from "react";
import PageHeader, { Page } from "../components/PageHeader";
import { Switch } from "../components/ui";
import { useSettings } from "../hooks/useSettings";

function Group({ theme, title, hint, children }) {
  return (
    <section className="space-y-2.5">
      <div>
        <h2 className={`text-[13px] font-medium ${theme.text}`}>{title}</h2>
        {hint && <p className={`mt-0.5 text-[12px] ${theme.subtext}`}>{hint}</p>}
      </div>
      <ul className={`rounded-xl border ${theme.panel} ${theme.panelBorder}`}>{children}</ul>
    </section>
  );
}

function Row({ theme, children }) {
  return <li className={`px-4 py-2.5 border-t first:border-t-0 ${theme.panelBorder}`}>{children}</li>;
}

export default function SettingsPage({ theme }) {
  const { settings, setSetting, rates } = useSettings();
  const cny = rates?.CNY;

  return (
    <Page width="max-w-[720px]">
      <PageHeader theme={theme} title="Settings" hint="Changes apply right away and are saved in this browser." />

      <div className="space-y-8">
        <Group theme={theme} title="Prices">
          <Row theme={theme}>
            <Switch
              theme={theme}
              checked={settings.cnyForChinaMarkets}
              onChange={(v) => setSetting("cnyForChinaMarkets", v)}
              label="Type YouPin and Buff163 prices in RMB"
              hint={
                <>
                  Picking YouPin or Buff163 switches the price field to ¥, so you can copy the price as it is.
                  It is saved in USD{cny ? <> at today's rate, <span className="font-mono tabular-nums">$1 = ¥{cny.toFixed(2)}</span></> : null}.
                </>
              }
            />
          </Row>
        </Group>

        <Group theme={theme} title="Trades">
          <Row theme={theme}>
            <Switch
              theme={theme}
              checked={settings.youpinDefaultOnTrades}
              onChange={(v) => setSetting("youpinDefaultOnTrades", v)}
              label="Start incoming and outgoing trades on YouPin"
              hint="New trade cards pick YouPin instead of CSFloat. Trades with a CSFloat price still pick CSFloat."
            />
          </Row>
        </Group>
      </div>
    </Page>
  );
}
