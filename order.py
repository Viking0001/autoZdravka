# -*- coding: utf-8 -*-
import requests
import re
import os
import json
from bs4 import BeautifulSoup

# === PŘIHLAŠOVACÍ ÚDAJE ===
USERNAME = "username"
PASSWORD = "password"
# ==========================

# Dny a data, kdy se nema obednavat nacitame ze souboru ignore.txt
IGNORE_DAYS_FILE = "ignore.txt"

def load_ignore_days():
    if os.path.exists(IGNORE_DAYS_FILE):
        with open(IGNORE_DAYS_FILE, "r", encoding="utf-8") as f:
            return [line.strip() for line in f if line.strip() and not line.strip().startswith("#")]
    return []

IGNORE_DAYS = load_ignore_days()

HISTORY_FILE = "obedy_historie.json"
BASE_URL = "https://strav.nasejidelna.cz/0372"
LOGIN_PAGE = f"{BASE_URL}/login"
LOGIN_ACTION = f"{BASE_URL}/j_spring_security_check"
MONTH_PAGE = f"{BASE_URL}/faces/secured/month.jsp"

def load_history():
    if os.path.exists(HISTORY_FILE):
        with open(HISTORY_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}

def save_history(history):
    with open(HISTORY_FILE, "w", encoding="utf-8") as f:
        json.dump(history, f, indent=4, ensure_ascii=False)

session = requests.Session()

# 1. GET login stranky - ziskame CSRF token
print("Nacitam prihlasovaci stranku...")
response = session.get(LOGIN_PAGE)
response.raise_for_status()

soup = BeautifulSoup(response.text, "html.parser")
csrf_input = soup.find("input", {"name": "_csrf"})
csrf_token = csrf_input.get("value") if csrf_input else session.cookies.get("XSRF-TOKEN", "")

# 2. POST - prihlaseni
payload = {
    "j_username": USERNAME,
    "j_password": PASSWORD,
    "terminal": "false",
    "_csrf": csrf_token,
    "targetUrl": "/faces/secured/main.jsp?status=true&printer=&keyboard=",
}

print("Prihlasuji se...")
login_response = session.post(
    LOGIN_ACTION,
    data=payload,
    headers={"Content-Type": "application/x-www-form-urlencoded", "Referer": LOGIN_PAGE},
    allow_redirects=True,
)
login_response.raise_for_status()

if "login" in login_response.url:
    print("[CHYBA] Prihlaseni se nezdarilo! Zkontroluj uzivatelske jmeno a heslo.")
    exit(1)

print(f"[OK] Prihlaseni uspesne! ({login_response.url})\n")

# 3. Nacteme mesicni prehled obedu
print("Nacitam mesicni prehled obedu...")
month_response = session.get(MONTH_PAGE)
month_response.raise_for_status()
month_soup = BeautifulSoup(month_response.text, "html.parser")

def get_status(btn_classes):
    if "ordered" in btn_classes:
        return "[OBJEDNANO]"
    elif "disabled" in btn_classes:
        return "[uzavreno]"
    elif "enabled" in btn_classes:
        return "[lze objednat]"
    return ""

def get_short_meal(meal_text):
    parts = meal_text.split(",")
    if len(parts) > 1:
        return parts[1].strip()
    return meal_text.strip()

# 4. Parsujeme dny a jejich jidla
print("=" * 60)
print("MESICNI PREHLED OBEDU")
print("=" * 60)

history = load_history()
new_history_entries = 0

day_divs = month_soup.find_all("div", class_="day-header")

parsed_days = {}

for day_div in day_divs:
    day_text = day_div.get_text(" ", strip=True).replace("\xa0", " ")
    print(f"\n>> {day_text}")

    day_id = day_div.get("id", "")
    date_str = day_id.replace("day-", "")
    order_content = month_soup.find("div", id=f"orderContent{date_str}")
    if not order_content:
        print("   (zadne jidlo)")
        continue

    parsed_days[date_str] = {
        "text": day_text,
        "ordered": None,
        "meals": {},
        "can_order": False
    }

    items = order_content.find_all("div", class_="jidelnicekItem")
    
    can_order_any = False
    for idx, item in enumerate(items, 1):
        label_span = item.find("span", class_="smallBoldTitle")
        label = label_span.get_text(strip=True) if label_span else f"Obed{idx}"

        center_div = item.find("div", class_="jidWrapCenter")
        if center_div:
            for sub in center_div.find_all("sub"):
                sub.decompose()
            meal_text = center_div.get_text(" ", strip=True).strip()
        else:
            meal_text = "(nezname)"

        parsed_days[date_str]["meals"][idx] = meal_text

        btn = item.find("a", class_="button-link-main")
        btn_classes = btn.get("class", []) if btn else []
        
        status = get_status(btn_classes)
        print(f"   {label}: {meal_text[:60]}... {status}")
        
        if status == "[OBJEDNANO]":
            parsed_days[date_str]["ordered"] = idx
        elif status == "[lze objednat]":
            can_order_any = True

    parsed_days[date_str]["can_order"] = can_order_any

print("\n" + "=" * 60)

# Ulozime historii objednanych jidel (pokud je objednano manualne)
for date_str, day_data in parsed_days.items():
    ordered_idx = day_data["ordered"]
    if ordered_idx is not None:
        meal_text = day_data["meals"].get(ordered_idx)
        if meal_text and "NEVAŘÍ SE" not in meal_text.upper():
            short_meal = get_short_meal(meal_text)
            if short_meal not in history:
                history[short_meal] = {"count": 0, "dates": []}
            
            # Bezpecne prichystame pole pro pripad starsich JSON dat
            if "auto_dates" not in history[short_meal]:
                history[short_meal]["auto_dates"] = []
                
            # Pokud neni ani v rucnich, ani v automatickych objednavkach, bere se jako nova rucni objednavka
            if date_str not in history[short_meal]["dates"] and date_str not in history[short_meal]["auto_dates"]:
                history[short_meal]["dates"].append(date_str)
                history[short_meal]["count"] += 1
                new_history_entries += 1

if new_history_entries > 0:
    save_history(history)
    print(f"[INFO] Historie aktualizovana o {new_history_entries} novych zaznamu.\n")

# 5. Objednani obedu
def order_meal(soup, date: str, meal_number: int):
    ORDER_BASE = f"{BASE_URL}/faces/secured/"
    order_content = soup.find("div", id=f"orderContent{date}")
    if not order_content:
        return False

    items = order_content.find_all("div", class_="jidelnicekItem")
    if meal_number < 1 or meal_number > len(items):
        return False

    item = items[meal_number - 1]
    btn = item.find("a", class_="button-link-main")
    if not btn:
        return False

    # Vytahneme URL z onClick
    onclick = btn.get("onclick", "")
    match = re.search(r"ajaxOrder\(this,\s*'([^']+)'", onclick)
    if not match:
        return False

    order_relative_url = match.group(1).replace("&amp;", "&")
    order_url = ORDER_BASE + order_relative_url

    order_resp = session.get(order_url, headers={"Referer": MONTH_PAGE})
    order_resp.raise_for_status()

    # Overeni
    verify_resp = session.get(MONTH_PAGE)
    verify_soup = BeautifulSoup(verify_resp.text, "html.parser")
    oc = verify_soup.find("div", id=f"orderContent{date}")
    if oc:
        v_items = oc.find_all("div", class_="jidelnicekItem")
        if meal_number <= len(v_items):
            v_btn = v_items[meal_number - 1].find("a", class_="button-link-main")
            if v_btn and "ordered" in v_btn.get("class", []):
                return verify_soup
    return False

# 6. Automaticke objednavani algoritmem
print("AUTOMATICKE OBJEDNAVANI")
print("=" * 60)

current_soup = month_soup

for date_str, day_data in parsed_days.items():
    if day_data["ordered"] is None and day_data["can_order"]:
        
        # Zkontrolovat, jestli den neni v ignorovanych
        day_text_lower = day_data["text"].lower()
        should_ignore = False
        for ignore_elt in IGNORE_DAYS:
            if ignore_elt.lower() in day_text_lower or ignore_elt == date_str:
                should_ignore = True
                break
                
        if should_ignore:
            print(f"\nDen {date_str} ({day_data['text']}) PRESKAKUJI (nastaveno v IGNORE_DAYS).")
            continue

        print(f"\nDen {date_str} ({day_data['text']}) nema vybrany obed.")
        
        best_idx = 1
        best_score = -1
        
        for idx, meal_text in day_data["meals"].items():
            if "NEVAŘÍ SE" in meal_text.upper():
                continue
                
            short_meal = get_short_meal(meal_text)
            meal_data = history.get(short_meal, {"count": 0})
            score = meal_data["count"]
            print(f"  Obed{idx} skore: {score} ({short_meal})")
            
            if score > best_score:
                best_score = score
                best_idx = idx
                
        if best_score == -1:
            print(f"  [INFO] Zadny obed k objednani nenalezen (napr. se nevari). Preskakuji.")
            continue
            
        print(f"  ==> Vybran Obed{best_idx} se skorem {best_score}.")
        
        new_soup = order_meal(current_soup, date_str, best_idx)
        if new_soup:
            print(f"  [OK] Obed uspesne objednan!")
            current_soup = new_soup
            
            # Ulozime informaci, ze tento obed objednal skript (abychom nepricitali bod jako rucni)
            meal_text = day_data["meals"][best_idx]
            if "NEVAŘÍ SE" not in meal_text.upper():
                short_meal = get_short_meal(meal_text)
                if short_meal not in history:
                    history[short_meal] = {"count": 0, "dates": []}
                    
                if "auto_dates" not in history[short_meal]:
                    history[short_meal]["auto_dates"] = []
                    
                # Pokud tady den jeste neni evidovany, zapiseme do strojne vygenerovanych dat
                if date_str not in history[short_meal]["dates"] and date_str not in history[short_meal]["auto_dates"]:
                    history[short_meal]["auto_dates"].append(date_str)
                    save_history(history)
        else:
            print(f"  [CHYBA] Objednani selhalo nebo neproslo overenim.")

print("\nHotovo!")
