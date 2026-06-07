# Jidelna

Projekt pro praci s obedovym systemem `strav.nasejidelna.cz/0372`.
Obsahuje Python skripty pro stazeni historie/objednavani a mobilni aplikaci v Expo/React Native.

## Prihlasovaci udaje

V repozitari nejsou ulozene realne prihlasovaci udaje. Ve zdrojacich jsou jen placeholdery:

- `USERNAME = "username"`
- `PASSWORD = "password"`
- ve `mobilni_aplikace/App.js`: vychozi hodnoty `username` a `password`

Pred pouzitim si je nastav lokalne na svoje skutecne udaje. Pokud projekt posilas na GitHub, skutecne heslo do commitu nedavej.

## Python skripty

```bash
pip install -r requirements.txt
python get_history.py
python order.py
```

## Mobilni aplikace

```bash
cd mobilni_aplikace
npm install
npx expo start
```

V mobilu otevri Expo Go a naskenuj QR kod.

## GitHub priprava

Soubor `.gitignore` ignoruje:

- `node_modules/`
- `.expo/`
- lokalni `.env` soubory
- osobni vygenerovane JSON historie obedu
- `ignore.txt` s lokalnimi vyjimkami objednavani
