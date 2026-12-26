# Snöspurten

Ett rörelsespel i 3D för hemmabruk. Barnen hoppar, duckar och kliver i sidled framför webbkameran, och figuren på banan gör likadant.

- **Fjälltoppen:** tre hjärtan och en ny, svårare nivå var 30:e sekund. Tio klarade hinder i rad ger ett hjärta tillbaka.
- **Två miljöer:** vinter eller djungel med tempelruiner, lianer och stenbumlingar. Väljs i menyn. Reglerna och topplistorna är gemensamma.
- **Stjärnor och superkrafter:** stjärnorna laddar superkraften, som startas med en rörelse.
- **Tidsrunda:** jämnt tempo i 60, 90 eller 180 sekunder. Ingen kan förlora.
- Varje barn har en egen spelare med färger, topplisteplaceringar och gränser som passar just dess hopp.
- Föräldrasidan på `/foralder` visar statistik och låter dig ändra gränserna.

Kamerabilden tolkas i webbläsaren på datorn ni spelar på. Bilder skickas eller sparas aldrig. Servern sparar smeknamn, poäng och mätvärden om rörelserna.

## Installera på Docker-VM:en

VM:en räcker som den är (2 kärnor, 2 GB). Kroppsspårning och grafik körs på datorn ni spelar på. Containern använde cirka 20 MB minne i test och är begränsad till 256 MB. Bygget behöver internet, men sedan klarar sig spelet utan.

**1. Kopiera koden.** På laptopen, i en klon av repot:

```powershell
git fetch origin
git archive --format=zip -o snospurten.zip origin/main
scp snospurten.zip isac@192.168.50.12:/tmp/
```

**2. Packa upp och ställ in.** På VM:en:

```bash
sudo install -d -o isac -g isac /opt/apps/snospurten
cd /opt/apps/snospurten
unzip -o /tmp/snospurten.zip
mkdir -p data                        # måste ägas av uid 1000
cp -n .env.example .env && chmod 600 .env
sudo ss -ltnp '( sport = :443 or sport = :80 )'
```

Visar sista kommandot att något redan lyssnar, byt `HTTPS_PORT` och `HTTP_PORT` i `.env`, till exempel till 8443 och 8080.

**3. Skapa certifikatet och starta.**

```bash
bash skapa-certifikat.sh
docker compose up -d --build
docker compose ps                    # ska visa "healthy" efter en halv minut
```

**4. Installera rotcertifikatet** en gång på varje dator ni spelar på. Webbläsare släpper bara fram kameran på sidor med betrodd HTTPS. I PowerShell på Windows:

```powershell
scp isac@192.168.50.12:/opt/apps/snospurten/secrets/ca/snospurten-rot.crt .
Import-Certificate -FilePath .\snospurten-rot.crt -CertStoreLocation Cert:\CurrentUser\Root
```

Svara Ja på frågan och starta om webbläsaren. Certifikatet gäller bara för namnet och IP-adressen i `.env`, så det kan inte användas för andra webbplatser.

**5. Spela.** Öppna <https://192.168.50.12> eller, om namnet går att slå upp hemma, <https://docker.home.arpa>.

Spelet har ingen inloggning. Alla i hemnätet kan spela, öppna föräldrasidan och ta bort spelare. Öppna det därför inte mot internet.

## Drift

| Vad | Hur |
|---|---|
| Uppdatera | Steg 1, `unzip -o` och `docker compose up -d --build`. `data/`, `secrets/` och `.env` ligger inte i zipfilen och lämnas orörda. |
| Loggar | `docker compose logs -f` |
| Övervakning | Lägg checkens adress i `HC_PING_URL`. Period 5 minuter, grace 10 minuter. Den larmar även om databaskopian misslyckas eller certifikatet snart går ut. |
| Säkerhetskopia | En databaskopia per dag i `data/backup/`, de sju senaste sparas. Mappen följer med i Proxmox-backupen. |
| Förnya certifikatet | `bash skapa-certifikat.sh` inom 820 dagar. Det nya börjar gälla inom en timme. Datorerna behöver inte göras om. |

Återställa en kopia:

```bash
docker compose down
cp data/backup/snospurten-ÅÅÅÅ-MM-DD.sqlite data/snospurten.sqlite
docker compose up -d
```

**Caddy senare:** ta bort `TLS_CERT` och `TLS_KEY` i `docker-compose.yml`, så svarar spelet med vanlig HTTP på port 8080 i containern. Låt Caddy sköta HTTPS framför.

## Spela

1. Välj spelare, läge och *Starta med kamera*. Godkänn kameran.
2. Ställ dig cirka två meter bort, så att du syns från huvudet till knäna.
3. Tryck på *Jag är redo*, eller håll upp båda händerna över huvudet i en sekund. Stå still i tre sekunder.
4. Första gången kommer en övning med två hopp, en duckning och steg åt sidorna. Den ställer in gränserna.

**Stjärnor.** Små stjärnor tas genom att stå i rätt fil. De stora sitter högt och tas genom att sträcka upp en hand i rätt fil. När mätaren är full visas *Superkraft!* och barnet väljer genom att göra rörelsen:

| Superkraft | Rörelse | Vad händer |
|---|---|---|
| Flyg | Armarna rakt ut i en knapp halv sekund | Figuren flyger över hindren i minst 5 sekunder |
| Jättesnöboll | Spring på stället, fyra steg | En snöboll krossar hindren i minst 5 sekunder. I djungeln är det en stenbumling. Syns inte knäna räknas armarnas pendling i stället. |
| Färdmedel | Händerna på huvudet i cirka en halv sekund, som en hjälm | Skateboard, hoverboard, kickbike, cykel eller inlines. Farten ökar hela tiden tills man kör in i ett hinder. Då försvinner färdmedlet i stället för ett hjärta, och farten går tillbaka till den vanliga. |

När superkraften är redo är banan fri i några sekunder, så att barnet hinner göra rörelsen. Det upprepas var tolfte sekund tills kraften används.

**Turas om.** Välj flera spelare i menyn. Efter varje runda håller nästa barn upp händerna, och kameran ställs in på nytt av sig själv.

**Ljud.** Varje rörelse har ett eget ljud. Finns en svensk röst installerad på datorn läses rörelserna också upp. Röster som skickar text till internet används inte.

Tangenter: pilar eller WASD, mellanslag hoppar, 1–3 startar superkrafterna, Esc pausar, C kalibrerar om och M styr ljudet. Rundor utan kamera sparas men räknas inte på topplistan.

| Problem | Prova |
|---|---|
| Kameran släpps inte fram | Adressen ska börja med `https://` och sidan ska inte visa någon certifikatvarning. Se steg 4. |
| Hopp missas | Föräldrasidan visar om de är för små eller för sena. Sänk gränsen eller gör om övningen. |
| Spelet reagerar sent | Mer ljus i rummet, och stäng andra tunga program. Bilder per sekund syns under kamerabilden. |
| "Kliv in i bild" | Backa, eller vinkla kameran så att hela överkroppen syns. |

## Förbättra spelet med loggen

Föräldrasidan har en knapp som laddar ned loggen: varje runda, varje hinder och hur kroppen rörde sig runt missarna. För varje försök att starta en superkraft sparas också hur mycket ben och händer rörde sig och om de syntes i bild. Smeknamn och bilder är inte med. Lägg inte filen i git.

## Utveckling

Kräver Node 24.

```bash
npm ci && npm run vendor             # hämtar bibliotek och posemodell till public/vendor
npm start                            # http://localhost:8080, kameran fungerar på localhost
npm test                             # regler, rörelsetolkning och server
node test/webb/fjall.mjs             # hela spelet i webbläsare, kräver Playwright
node test/webb/ovrigt.mjs
node test/webb/kraft.mjs
node test/webb/fard.mjs
node test/webb/djungel.mjs
node test/webb/kamera.mjs
```

| Fil | Innehåll |
|---|---|
| `public/js/config.js` | Alla värden som är tänkta att justeras |
| `public/js/reader.js` | Rörelsetolkning, kalibrering och övning |
| `public/js/rules.js`, `game.js` | Svårighetskurva, hinder, poäng och hjärtan |
| `public/js/recorder.js` | Loggen per hinder |
| `public/js/djungel.js` | Djungelmiljön: hinder, tempel, växter och himlar |
| `public/js/world.js`, `avatar.js`, `krafter.js` | 3D-världen, figuren, stjärnor, superkrafter och färdmedel |
| `server/` | Webbserver, API och SQLite |

`@mediapipe/tasks-vision` är låst till 0.10.35, eftersom version 1.0 och senare skickar användningsdata till Google.
