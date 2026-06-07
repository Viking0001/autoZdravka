# -*- coding: utf-8 -*-
import requests
import re
import os
import json
from bs4 import BeautifulSoup
from datetime import datetime

# === PŘIHLAŠOVACÍ ÚDAJE ===
USERNAME = "username"
PASSWORD = "password"
# ==========================

BASE_URL = "https://strav.nasejidelna.cz/0372"
LOGIN_PAGE = f"{BASE_URL}/login"
LOGIN_ACTION = f"{BASE_URL}/j_spring_security_check"
HISTORY_PAGE = f"{BASE_URL}/faces/secured/objednavky.jsp"

session = requests.Session()

def login():
    print("Nacitam prihlasovaci stranku...")
    response = session.get(LOGIN_PAGE)
    response.raise_for_status()

    soup = BeautifulSoup(response.text, "html.parser")
    csrf_input = soup.find("input", {"name": "_csrf"})
    csrf_token = csrf_input.get("value") if csrf_input else session.cookies.get("XSRF-TOKEN", "")

    payload = {
        "j_username": USERNAME,
        "j_password": PASSWORD,
        "terminal": "false",
        "_csrf": csrf_token,
        "targetUrl": "/faces/secured/main.jsp",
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
        print("[CHYBA] Prihlaseni se nezdarilo!")
        return False
    
    print("[OK] Prihlaseni uspesne.")
    return True

def get_history(start_date="01.01.2024", end_date=None):
    if not end_date:
        end_date = datetime.now().strftime("%d.%m.%Y")
    
    print(f"Ziskavam historii od {start_date} do {end_date}...")
    
    # 1. GET - ziskame ViewState a CSRF a nazvy poli
    resp = session.get(HISTORY_PAGE)
    soup = BeautifulSoup(resp.text, "html.parser")
    
    try:
        view_state = soup.find("input", {"name": "javax.faces.ViewState"}).get("value")
        csrf_token = soup.find("input", {"name": "_csrf"}).get("value")
        
        # Najdeme nazvy poli pro start a end date (JSF je generuje dynamicky)
        start_input = soup.find("input", class_="datepicker")
        end_input = soup.find_all("input", class_="datepicker")[1] if len(soup.find_all("input", class_="datepicker")) > 1 else None
        
        start_name = start_input.get("name") if start_input else "content:filterDateForm:startDate"
        end_name = end_input.get("name") if end_input else "content:filterDateForm:endDate"
        
        # Najdeme tlacitko filtru
        filter_btn = soup.find("input", {"type": "submit", "value": "Filtrovat objednávky"})
        btn_name = filter_btn.get("name") if filter_btn else "content:filterDateForm:j_id_jsp_1033084047_7pc4"

        payload = {
            "javax.faces.ViewState": view_state,
            "_csrf": csrf_token,
            "content:filterDateForm_SUBMIT": "1",
            start_name: start_date,
            end_name: end_date,
            btn_name: "Filtrovat objednávky"
        }
        
        # 2. POST s filtrem
        history_resp = session.post(HISTORY_PAGE, data=payload, headers={"Referer": HISTORY_PAGE})
        history_resp.raise_for_status()
        return history_resp.text
    except Exception as e:
        print(f"[CHYBA] Nepodarilo se pripravit POST zadost: {e}")
        return resp.text

def parse_history(html):
    soup = BeautifulSoup(html, "html.parser")
    # Tabulka ma class 'tableDataShow'
    table = soup.find("table", class_="tableDataShow")
    
    if not table:
        return []

    rows = table.find_all("tr", class_="mouseOutRow")
    orders = []
    
    for row in rows:
        cols = row.find_all("td")
        if len(cols) < 8:
            continue
            
        # Sloupce: Datum, Varianta, Popis, Objednano, Vydejna, Mnozstvi, Vydano, Cena
        # Popis jidlo je v td[2]
        jidlo_td = cols[2]
        # Vyndame br a prebytecne bily znaky
        full_text = jidlo_td.get_text(" ", strip=True).replace("\n", " ").strip()
        
        # Vytahneme vetu mezi prvni a druhou carkou (hlavni jidlo)
        # Pouzijeme chytrejsi split, ktery ignoruje carky v zavorkach
        parts = []
        current = []
        depth = 0
        for char in full_text:
            if char == '(': depth += 1
            elif char == ')': depth -= 1
            if char == ',' and depth == 0:
                parts.append("".join(current).strip())
                current = []
            else:
                current.append(char)
        parts.append("".join(current).strip())

        main_dish = full_text # fallback
        if len(parts) > 1:
            main_dish = parts[1] # To co je za prvni carkou
        
        # Očistíme jídlo od středníků a přebytečných mezer a převedeme na malá písmena
        main_dish = main_dish.strip().strip(";").lower()
        main_dish = re.sub(r'\s+', ' ', main_dish).strip()
        
        data = {
            "datum": cols[0].get_text(strip=True),
            "jidlo": main_dish
        }
        orders.append(data)
        
    return orders

if __name__ == "__main__":
    if login():
        # Ziskame historii od roku 2022 (skutecna historie uzivatele zacina cca 2024)
        html = get_history(start_date="01.01.2022")
        history_data = parse_history(html)
        
        if history_data:
            output_file = "vypis_historie.json"
            with open(output_file, "w", encoding="utf-8") as f:
                json.dump(history_data, f, indent=4, ensure_ascii=False)
            
            print(f"\n[OK] Ziskano {len(history_data)} zaznamu z cele historie.")
            print(f"Vysledek byl ulozen do: {output_file}")
            
            # Vypiseme prvnich 20 zaznamu pro kontrolu
            print("\nPrehled objednavek:")
            for order in history_data:
                print(f"- {order['datum']}: {order['jidlo']}")
        else:
            print("Zadne zaznamy nebyly nalezeny.")
