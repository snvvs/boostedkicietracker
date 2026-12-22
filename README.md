# boostedkicietracker
dla moich ulubionych kolezanek &lt;3

Dashboard statystyk sześciu kont EUNE, przygotowany do samodzielnego wdrożenia na GitHub Pages. Solo/Duo i Ranked Flex są kolekcjonowane i wyświetlane osobno.

## 1. Szybki podgląd (bez API)

Rozpakuj ZIP. Otwórz `site/index.html` w Safari lub Chrome. Wszystkie statystyki w trybie demo są fikcyjne (wszystkie nazwy kont są przykładowe). Niczego nie instalujesz. Aplikacja nie potrzebuje Reacta, npm ani kompilacji: działa jako statyczny HTML/CSS/JavaScript. Grafiki championów i itemów są pobierane z oficjalnego CDN Data Dragon, gdy jest dostępny; bez internetu pojawiają się zastępcze inicjały i sloty.

## 2. Repozytorium i darmowy hosting

**Ważne:** GitHub Free udostępnia GitHub Pages dla publicznego repozytorium, a strona i jej dane są publiczne. Nie publikuj prawdziwych danych bez poinformowania zainteresowanych graczy oraz uzyskania właściwej akceptacji/klucza Riot. Personal API Key nie może zasilać publicznej aplikacji. Najpierw możesz udostępnić wyłącznie prototyp demo, z fikcyjnymi wynikami (jeśli nie chcesz jeszcze upubliczniać nicków, zmień je w accounts.json i ponownie uruchom `python3 collector/demo.py`).

1. Repozytorium → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Wejdź w **Actions → BoostedKicieTracker → Run workflow → main → Run workflow**. Pierwszy push może uruchomić workflow przed włączeniem Pages; w takim wypadku uruchom go ręcznie po konfiguracji.
3. Po udanym deployu adres to: `https://snvvs.github.io/boostedkicietracker/` (jeśli wybrałaś tę nazwę repo i login). Początkowo działa tylko demo.

## 3. Riot API (prawdziwe dane)

- https://developer.riotgames.com/ — zaloguj się i zarejestruj produkt.
- Development API Key jest przeznaczony do prywatnych testów i wygasa co 24 godziny. Personal API Key jest dla prywatnych projektów / małych zamkniętych społeczności. **Publiczne GitHub Pages wymaga zatwierdzenia odpowiedniej aplikacji i Production API Key**. Nie uruchamiaj prawdziwego publicznego trackera na kluczu development/personal.
- Dla prywatnego testu na własnym komputerze (nie publikować pliku wynikowego): w folderze projektu
  ```bash
  read -s "RIOT_API_KEY?Riot API key: "
  export RIOT_API_KEY
  python3 collector/track.py --state /tmp/kicie-private-state.json --output /tmp/kicie-private-data.js
  unset RIOT_API_KEY
  ```
  Polecenie read powyżej jest dla domyślnego macOS zsh. W bash można użyć `read -rsp "Riot API key: " RIOT_API_KEY`. Aby obejrzeć prywatny wynik, skopiuj pliki site do innego folderu poza repozytorium i zastąp tam data.js plikiem /tmp/kicie-private-data.js.
- Przed zmianą accounts.json pamiętaj, że nazwy i historia gier będą publiczne. Zastąp fikcyjne nazwy tylko kontami przeznaczonymi do publicznego trackowania. Gdy otrzymasz właściwy klucz produkcyjny i akceptację Riot, wejdź w repozytorium: **Settings → Secrets and variables → Actions → Secrets → New repository secret**. Nazwa: `RIOT_API_KEY`, wartość: klucz Riot.
- W tym samym miejscu → **Variables → New repository variable**. Nazwa: `ENABLE_LIVE_TRACKING`, wartość: `true`. Dopóki zmienna nie jest ustawiona, workflow wdraża wyłącznie oznaczone demo.
- **Actions → BoostedKicieTracker → Run workflow**. Pierwsze pobranie (maks. 10 ostatnich gier na kolejkę i konto) może potrwać kilka minut; skrypt limituje zapytania. Następne aktualizacje są planowane co pięć minut. Harmonogram GitHub Actions może mieć opóźnienia i nie jest gwarancją czasu rzeczywistego.
- W razie błędu sprawdź log joba collect. Jeśli pojawia się 401 lub 403, sprawdź ważność i uprawnienia klucza. 404 dla konta może oznaczać zmianę Riot ID lub niepoprawne dane. Nigdy nie zapisuj wartości klucza w plikach repozytorium ani w frontendzie.
- Zatrzymanie trackingu: usuń zmienną lub ustaw `ENABLE_LIVE_TRACKING=false`. Już opublikowana historia i commity nie znikają automatycznie. Jeśli chcesz usunąć publiczne dane, wyłącz Pages i usuń je również z historii repozytorium; wcześniejsze kopie publiczne mogą nadal istnieć.

## 4. Jak działa tracker

- Account-V1 (EUROPE) rozpoznaje Riot ID i PUUID; League-V4 (EUN1) pobiera rangi, LP, W/L. Match-V5 (EUROPE) pobiera mecze 420 i 440. Identyfikator PUUID nie jest zapisywany w plikach — do dopasowań wystarcza jednokierunkowy skrót. Riot ID i statystyki są jednak jawne.
- Kolektor zapisuje stan w `data/state.json` i generuje `site/data.js` do wdrożenia. Workflow commit'uje wyłącznie stan; generowane dane live nie są mieszane z demem. Historia zachowuje się po restarcie i jest deduplikowana po match ID. Zwykła aktualizacja na razie odzyskuje do 500 nowych meczów/konto/kolejkę (po dłuższej przerwie potrzebny może być ręczny backfill).
- LP: Riot nie zwraca przyrostu LP dla każdego meczu w historii. Pierwsza obserwacja rozpoczyna wykres (nie ma rekonstrukcji historycznego LP). Do przypisania różnicy konkretnemu meczowi wymagamy jednego nowego zakończonego meczu w okresie między próbkami i zgodności przyrostu licznika W/L. Kilka gier, remake, opóźniona aktualizacja API, reset rankingu itd. pozostawią LP meczu jako „—”. Wartość LP jest zmianą znormalizowanej pozycji drabiny (100 LP na dywizję; Master+ wspólna skala), a nie bezpośrednio odczytaną nagrodą z klienta.
- Wykresy korzystają z zapisanych obserwacji i zerują bazę po wykrytym resecie W/L lub utracie rangi. Dzienny/tygodniowy bilans jest liczony od najwcześniejszej dostępnej obserwacji w okresie (gdy jest wcześniejsza obserwacja, używa jej jako bazy).
- Premade: API nie podaje informacji o tym, kto poszedł do kolejki razem. Widzimy wspólną drużynę, a z zewnętrznych kont pokazujemy powtarzających się sojuszników po co najmniej dwóch grach. To **nie jest dowód na duo**; matchmaking może skojarzyć tych samych graczy przypadkowo. Statystyki LP partnerów sumują tylko mecze z przypisaną zmianą LP i pokazują pokrycie.
- Dashboard: ranking według rangi lub LP, filtry kolejki i daty, historia meczów z rozkładanym scoreboardem drużyn, itemy, KDA, CS, gold, damage, wykres LP, profile i zestawienia partnerów.
- Do pierwszego uruchomienia dołączone dane demo; end-to-end live nie był możliwy do przetestowania bez klucza Riot i dostępu do repozytorium.

## 5. Struktura

```
boostedkicietracker/
├── .github/workflows/tracker.yml
├── accounts.json
├── collector/
│   ├── track.py
│   └── demo.py
├── data/
├── site/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── data.js
├── tests/test_track.py
└── README.md
```

### Testy kolektora
```bash
python3 -m unittest discover -s tests -v
```

### Źródła techniczne i zasady
- https://developer.riotgames.com/apis/
- https://developer.riotgames.com/docs/lol
- https://developer.riotgames.com/docs/portal
- https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
- https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows

BoostedKicieTracker is not endorsed by Riot Games and does not reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
