# Snöspurten

En brain break i 3D som styrs med kroppen framför webbkameran. Spelaren hoppar, duckar och kliver i sidled, och figuren på banan gör likadant.

Hela spelet ligger i [`index.html`](index.html). Det finns inget byggsteg. Three.js och MediaPipe hämtas från CDN, så datorn behöver internet vid start.

## Starta

Öppna `index.html` i Chrome, Edge eller Firefox på en dator med webbkamera. Vissa webbläsare, till exempel Safari, släpper inte fram kameran för lokala filer. Kör då en liten server i mappen och öppna `http://localhost:8000`:

```bash
python3 -m http.server
```

1. Tryck på **Starta med kamera** och godkänn kameran. Första gången laddas ungefär 17 MB.
2. Ställ dig ungefär två meter bort, så att du syns från huvudet till knäna.
3. Tryck på **Kalibrera**, eller håll upp båda händerna över huvudet i en sekund. Stå stilla medan spelet räknar ned från 3.
4. Spela. Rundan tar 60, 90 eller 180 sekunder och ingen åker ut.

| Hinder | Rörelse | Tangent |
|---|---|---|
| Stock eller snöbollar | Hoppa | Pil upp, W eller mellanslag |
| Skylt eller hängande paket | Ducka | Pil ned eller S (håll inne) |
| Snögubbe, pakettorn eller isvägg | Kliv åt en fri fil | Pil vänster/höger eller A/D |

Esc pausar, C kalibrerar om och M stänger av ljudet. På pekskärm går det att svepa.

Varje undviket hinder ger 10 poäng. Efter 5 i rad ges dubbla poäng och efter 10 i rad tredubbla.

## Så tolkas rörelserna

Kalibreringen mäter axlarnas höjd, spelarens mittpunkt och kroppslängden från axel till ankel. Alla gränser är andelar av kroppslängden, så ett barn och en vuxen behöver göra lika stora rörelser i förhållande till sin egen kropp.

Värdena finns i `CONFIG` överst i skriptet:

| Värde | Standard | Betydelse |
|---|---|---|
| `pose.JUMP_ON` | 0.12 | Axlarna 12 % över normalläget räknas som hopp |
| `pose.DUCK_ON` | 0.15 | Axlarna 15 % under normalläget räknas som duckning |
| `pose.LANE_EDGE` | 0.25 | Så långt i sidled ligger gränsen till nästa fil |
| `hit.EARLY`, `hit.LATE` | 0.4 och 0.12 | Tidsmarginal i sekunder runt varje hinder |
| `tempo` | | Banans fart och tid mellan hindren |

## Om något krånglar

- **Hopp eller duckning missas:** titta på de streckade linjerna i kamerarutan. Axlarna ska passera dem. Kalibrera om, eller sänk `JUMP_ON` eller `DUCK_ON` lite.
- **Fel person följs:** spelet följer en person i taget. Se till att bara spelaren syns i bilden.
- **Det hackar:** stäng andra flikar. Spelet sänker själv upplösningen när datorn inte hinner med. Siffran i kamerarutan visar hur många bilder per sekund som tolkas.
- **Felsökning:** `snospurten` i webbläsarens konsol visar aktuella mätvärden, till exempel `snospurten.reader.rise`.

## Integritet

Kamerabilden tolkas på den egna enheten. Den sparas inte och skickas inte vidare. MediaPipe är låst till version 0.10.35, eftersom biblioteket från version 1.0 skickar användningsdata till Google.

## Egen server

Vill du slippa CDN för kroppsspårningens stora filer kan du lägga dem i mappen `mediapipe/` bredvid `index.html`. Då används de i första hand. Artefakten på claude.ai är uppbyggd så.

- `vision_wasm_internal.wasm` från npm-paketet `@mediapipe/tasks-vision@0.10.35`
- `pose_landmarker_lite.json`, som är modellfilen `pose_landmarker_lite.task` packad som base64:

```bash
python3 -c "import base64,json; print(json.dumps({'base64': base64.b64encode(open('pose_landmarker_lite.task','rb').read()).decode()}))" > mediapipe/pose_landmarker_lite.json
```
