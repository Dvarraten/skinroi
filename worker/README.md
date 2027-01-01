# SkinROI hemma-worker (prototyp)

Ett litet Node-program som gör extensionens CSFloat-jobb utan att Chrome
behöver vara öppet:

- **Snipes:** hämtar de senaste CSFloat-listningarna och skickar dem till
  SkinROI, och slår upp lägsta pris för de (max 2) items som servern frågar om.
- **Säljpriser på Portfolio:** lägsta CSFloat-pris för dina items (max 3 anrop
  per runda, varje pris sparas 48 h).

Det körs på din dator (eller en Raspberry Pi) med din hemma-IP, i en egen
Playwright-Chromium där du har loggat in på csfloat.com en gång. Anropen görs
inne i en öppen csfloat.com-flik med sidans egen `fetch()`, alltså precis som
extensionen gör, och skickas till samma endpoints på SkinROI med samma
Bearer-hemlighet. Servern behöver inga ändringar.

**DMarket och YouPin/Buff163 sköts av servern.** Varje gång workern skickar
CSFloat-listningar hämtar servern DMarket också (om senaste scanningen är
äldre än 90 s) och prissätter allt mot YouPin/Buff163 via SteamDT. Snipes
fortsätter alltså med alla källor så länge workern kör, även när varken
Chrome eller Snipes-sidan är öppen.

**Steam-trades sköts inte här.** De kräver din Steam-inloggning och görs
fortfarande av extensionen.

## Takt (samma budget som extensionen)

- En enda kö för alla CSFloat-anrop, **18 s mellan varje** (max 3 i minuten).
  Att sidan laddas räknas också som ett anrop.
- En runda var 5:e minut: 1 flöde + 2 uppslag + 3 säljpriser = högst 6 anrop.
- Vid **429** pausas allt tills `Retry-After` / `X-RateLimit-Reset`, annars
  10 min som dubblas upp till 60 min. Pausen sparas på disk, så en omstart
  nollställer den inte.
- Inga proxies.
- **Windows:** om din vanliga Chrome är öppen hoppar workern över rundan,
  eftersom extensionen då gör samma sak. Annars skulle CSFloat få dubbla anrop
  från samma IP och SkinROI:s Redis dubbla skrivningar.

## Installera (PowerShell)

Kräver Node 20 eller nyare (`node -v`).

```powershell
cd C:\Users\ludvi\Documents\Programmering\Projekt\skinroi\worker
npm run setup                     # npm install + laddar ner Chromium (ca 150 MB)
Copy-Item env.example .env
notepad .env
```

## Koppla till ditt konto

Välj **ett** av sätten.

**A. Återanvänd extensionens hemlighet (rekommenderas).** Då ändras ingenting
på servern.

1. Öppna `chrome://extensions`, hitta SkinROI och klicka på länken
   **service worker** (under "Inspect views").
2. I fönstret som öppnas, gå till fliken **Console** och kör:
   ```js
   chrome.storage.local.get('skinroi_secret').then(r => console.log(r.skinroi_secret))
   ```
   (Chrome kan be dig skriva `allow pasting` först.)
3. Klistra in den långa strängen i `.env`: `SKINROI_SECRET=...`

**B. Ny parkopplingskod.** Skapa en kod i kontomenyn på skinroi.com och kör:

```powershell
npm run pair -- ABCD-EFGH
```

Obs: servern har bara en "ansluten extension" per konto, så sidan visar då
workern som anslutningen och nollställer tidpunkten för parkopplingen.
Extensionen fortsätter fungera ändå.

## Logga in på CSFloat (en gång)

```powershell
npm run login
```

Ett webbläsarfönster öppnas. Logga in på csfloat.com via Steam, och stäng
fönstret när du ser din avatar. Inloggningen sparas i `worker\.profile\`
(ligger i `.gitignore`, så den hamnar aldrig på GitHub).

## Köra

```powershell
npm run once    # en runda och sedan klart, bra för att testa
npm start       # kör tills du trycker Ctrl+C
```

Exempel på utskrift:

```
15:21:35 snipes: 50 listings, 3 deals
15:21:53 sell prices: pushed 3
```

Om `npm run login` kraschar med `spawn UNKNOWN` blockerar Windows Playwrights
Chromium. Sätt `BROWSER_CHANNEL=msedge` i `.env` så används Edge i stället.

Om CSFloat svarar med en Cloudflare-sida i stället för data: kör
`npm run login` igen, eller sätt `HEADLESS=false` i `.env` (då syns ett fönster,
minimera det). Hjälper inte det, prova `BROWSER_CHANNEL=chrome` för att
använda din installerade Chrome (då kan workern inte se om din vanliga Chrome
är öppen, så den kör alltid).

### Starta automatiskt när du loggar in i Windows (valfritt)

```powershell
$dir = "C:\Users\ludvi\Documents\Programmering\Projekt\skinroi\worker"
$action = New-ScheduledTaskAction -Execute "npm.cmd" -Argument "start" -WorkingDirectory $dir
$trigger = New-ScheduledTaskTrigger -AtLogOn
Register-ScheduledTask -TaskName "SkinROI worker" -Action $action -Trigger $trigger
```

Ta bort igen med `Unregister-ScheduledTask -TaskName "SkinROI worker"`.

### Raspberry Pi

Fungerar på 64-bitars Raspberry Pi OS: samma steg (`npm run setup`,
`npm run pair`, `npm run login` med skärm eller VNC, `npm start`). Där finns
ingen koll av om Chrome är öppen, så sätt antingen `RUN_SNIPES=0` när du
använder datorn, eller acceptera att listningar skickas två gånger då.

## Inställningar (`.env`)

| Nyckel | Standard | Vad |
| --- | --- | --- |
| `SKINROI_SECRET` | | Extensionens hemlighet (eller använd `npm run pair`) |
| `SKINROI_URL` | `https://www.skinroi.com` | `http://localhost:3000` mot `vercel dev` |
| `POLL_MINUTES` | `5` | Minuter mellan rundor (minst 5) |
| `HEADLESS` | `true` | `false` = synligt fönster |
| `BROWSER_CHANNEL` | | `msedge` = Microsoft Edge, `chrome` = din installerade Chrome |
| `SKIP_WHEN_CHROME_OPEN` | `1` | Windows: hoppa över rundan när Chrome är öppen |
| `WATCH_SECONDS` | `20` | Bevakningen: sekunder mellan kollarna (minst 20) |
| `YOUPIN_FEE` | `0.5` | Din säljavgift på YouPin i procent, för profiten i DM:en |
| `DISCORD_BOT_TOKEN` / `DISCORD_USER_ID` | | Bevakningen: boten som skickar DM och ditt Discord-ID |
| `RUN_SNIPES` / `RUN_SELL_PRICES` | `1` | `0` stänger av den delen |

## Bevaka nya billiga listings (`npm run watch`)

Ett eget program bredvid workern. Det har en egen inloggning på CSFloat
(egen webbläsarprofil i `worker\.profile-watch\`, egen kö och egen paus) och
läser nya listings ungefär var 20:e sekund. Du får ett Discord-DM när en listing

- ligger minst 5 % under Buff163:s lägsta pris, **eller**
- ligger minst 7 % under YouPins lägsta pris (avstängd från början), **eller**
- ligger högst 3 % över den högsta buy ordern på CSFloat (eller under den).

Filtren (från början $100.67 till $2080.54, float högst 0.36, Normal, Buy Now)
och procenten ändrar du på skinroi.com: **CSFloat watch** i sidebaren. Där väljer du också
lägsta liquidity: items under den ger inget larm och kostar inga uppslag. **Must be under both**
kräver att priset är under både Buff163 och YouPin. **Skip sudden price rises** (på från början,
30 %) tar bort items vars pris de senaste 7 dagarna ligger mer än så över de 3 veckorna innan.
Har ett item för få försäljningar för att räkna ut trenden larmas det ändå. Där syns
också alla larm och om programmet är igång.

DM:et har köpknapp, liquidity, float, högsta buy order och profit efter avgift
på Buff163 och YouPin (YouPin 0,5 %, ändras med `YOUPIN_FEE`; Buff163
har standardavgiften, inte dina egna från Settings). Det skickas så fort en regel slår till, och fylls sedan på när
programmet har kollat resten.

### Kom igång (en gång)

1. Workern måste vara kopplad till SkinROI (`SKINROI_SECRET`, se ovan). Det är
   ditt vanliga SkinROI-konto.
2. Logga in på CSFloat för bevakningen: `npm run watch:login`
3. Skapa en Discord-bot:
   1. Gå till <https://discord.com/developers/applications>, **New Application**,
      ge den ett namn.
   2. Fliken **Bot**: **Reset Token** och kopiera token till `.env`:
      `DISCORD_BOT_TOKEN=...` (dela den aldrig, den är botens lösenord).
   3. Fliken **OAuth2**, **URL Generator**: kryssa i `bot`, öppna länken längst
      ner och lägg till boten i en server där du själv är med (gör en egen om du
      inte har någon). Boten behöver inga rättigheter.
   4. I Discord: Inställningar, **Avancerat**, slå på **Utvecklarläge**.
      Högerklicka på ditt eget namn, **Kopiera användar-ID**, och lägg det i
      `.env`: `DISCORD_USER_ID=...`
4. Testa: `npm run watch:test` skickar ett låtsaslarm till dig.
5. Kör: `npm run watch` (Ctrl+C stänger av).

### Starta automatiskt med datorn

```powershell
npm run watch:autostart
```

Lägger en genväg i Windows Autostart-mapp (ingen administratör behövs). Nästa
gång du loggar in i Windows startar bevakningen i ett minimerat fönster som
heter **CSFloat watch**. Kraschar den startar den om efter en minut. Stäng
fönstret för att stoppa den. Den kan bara köra när datorn är på, inte i viloläge.
Ta bort autostarten: `npm run watch:autostart -- off`

### Stänga av från sidan

Knappen **Watch on** högst upp på **CSFloat watch** stänger av hela bevakningen:
inga anrop till CSFloat och inga DM. Programmet frågar en gång i minuten, så det
tar högst ett par minuter. Fönstret på datorn kan vara öppet, då går det att slå
på igen från sidan. Valet finns kvar när datorn startas om.

### Undercut-larm

Under **Undercut** på **CSFloat watch** ser du allt du har listat på CSFloat. Slå på de
skins du vill ha koll på, så får du ett DM när någon annan lägger ut samma item
billigare. Programmet kollar ungefär varannan minut. Är du redan underbjuden när du slår
på ett skin visas det på sidan, men du får inget DM förrän någon går ännu lägre.

### Om CSFloat bromsar

När CSFloat svarar 429 eller kvoten tar slut pausar programmet och säger till på
skinroi.com: en notis och en gul prick vid **CSFloat watch**. Sidan visar när
det hände, vilket anrop det var och hur många anrop som gjordes innan.

### Betyg och facit

Varje larm får ett betyg 0-100: ROI efter avgift (50), liquidity (30) och
pristrend senaste veckan (20). Det står i DM:et direkt. Är spärren mot prisuppgångar på
hämtas trenden före DM:et (högst 8 sekunder), annars efteråt.

Programmet kollar varje larm i en vecka och ser när det såldes och för hur mycket.
Köp hittas automatiskt: från bevakningens inloggning på CSFloat, från CSFloat-köpen i SkinROI
och från din Portfolio (samma item och float). Allt syns på **CSFloat watch** under
**Results** och **Daily**. Har datorn varit av hinner programmet ikapp när det startar.

### Takt

- Gränsen för nya listings (200 i timmen) verkar delas av allt på din uppkoppling: bevakningen,
  extensionen och dina egna sökningar på csfloat.com. Blir ett anrop nekat räknar programmet ut
  hur många som får plats och läser i jämn takt efter det. Går en timme bra ökar det lite igen.
  `WATCH_SECONDS` (minst 20) är den snabbaste takten.
- CSFloat räknar varje sorts anrop för sig, så de står inte i vägen för varandra:
  nya listings (ungefär 200 i timmen), buy orders (20 i minuten), prishistorik (500 om dagen) och koll av en enskild listing (50 000).
- DM:et visar ett kort som ser ut som korten på SkinROI. Programmet ritar det som en bild
  i en egen osynlig webbläsare. Är bilden inte klar inom 1,5 sekund skickas larmet som
  text och bilden läggs till efteråt. Kan den egna webbläsaren inte starta ritas kortet i
  bevakningens webbläsare. Kommer larmen ändå utan bild: kolla `version` på första raden
  (`git pull` och starta om), och kör `npm run watch:test`, som säger vad som är fel.
- DM:et skickas direkt när en regel slår till. Buy order och annat som kommer
  senare fylls på i samma DM.
- Buy orders sparas i 48 timmar per item och float-intervall. DM:et visar den
  sparade med ålder ("3 h old") tills den färska är hämtad. Regeln "nära buy
  order" går bara på färska.
- Har en listing väntat, till exempel på Buff-pris, kollar programmet att den
  fortfarande är till salu och att priset stämmer innan DM:et skickas.
- Listings som är dyrare än allt de jämförs med slås inte upp.
- Programmet läser CSFloats `X-RateLimit`-svar och sprider ut anropen när det
  börjar ta slut. Vid 429 pausar det, precis som workern.
- Körs vanliga workern samtidigt går båda ut från samma IP-adress. Pausas de
  ofta, höj `WATCH_SECONDS` eller stäng av den ena.
- Buff163-priser kommer från SkinROI (SteamDT) och kan vara några timmar gamla.
- CSFloat kan dölja buy orders om du kör VPN. Då stängs den regeln av en timme.

## Tester

```powershell
npm test
```

Testerna körs utan nätverk: kön och pauserna, säljpris-logiken och
Snipes-flödet mot fejkade svar.

## Att tänka på

- Automatiserad hämtning bryter troligen mot CSFloats användarvillkor, precis
  som extensionens hämtning. Risken är densamma: samma IP, samma konto, samma takt.
- Det här är en prototyp och har inte körts mot riktiga csfloat.com än.
