import os
import ctypes
import calendar
import threading
from datetime import date, timedelta
import requests
import keyboard
from PIL import Image, ImageDraw
import customtkinter as ctk

# ==========================================================
# CONFIGURATION LOCALE (MAMP)
# ==========================================================
API_URL = "http://localhost/agenda/backend-php/api/index.php"
# API_URL = "https://ton-domaine.fr/agenda/api/index.php"  # <-- Pour la prod

API_TOKEN = "ethan"
SHORTCUT = "alt gr+="

# Palette authentique Blue Rising
BG_DARK = "#050e17"
BG_NIGHT = "#061b29"
BG_INPUT = "#040c14"
BTN_CANARD = "#253b3d"
BTN_HOVER = "#314e51"
CREAM = "#f4e7dd"
SAND = "#cbb9a3"
TEXT_MUTED = "#8c857e"
DANGER = "#e05252"

JOURS_COURTS = ["LUN", "MAR", "MER", "JEU", "VEN", "SAM", "DIM"]
JOURS_LONGS = ["LUNDI", "MARDI", "MERCREDI", "JEUDI", "VENDREDI", "SAMEDI", "DIMANCHE"]
MOIS_LONGS = [
    "JANVIER", "FÉVRIER", "MARS", "AVRIL", "MAI", "JUIN",
    "JUILLET", "AOÛT", "SEPTEMBRE", "OCTOBRE", "NOVEMBRE", "DÉCEMBRE"
]

ctk.set_appearance_mode("dark")


class AgendaOverlay(ctk.CTk):
    def __init__(self):
        super().__init__()

        self.title("Calendrier}")
        self._set_app_icon()
        self.attributes("-topmost", True)
        self.attributes("-alpha", 0.92)
        self.configure(fg_color=BG_DARK)
        self.minsize(620, 520)

        width, height = 780, 640
        screen_w = self.winfo_screenwidth()
        x = (screen_w - width) // 2
        y = 50
        self.geometry(f"{width}x{height}+{x}+{y}")

        self.after(10, self._style_windows_titlebar)
        self.protocol("WM_DELETE_WINDOW", self.hide_overlay)

        # État du calendrier mensuel
        self.selected_date = date.today()
        self.view_year = self.selected_date.year
        self.view_month = self.selected_date.month
        self.calendar_open = True
        self.tasks = []
        self.is_visible = False

        self._build_ui()
        self.withdraw()

        self.bind("<Escape>", lambda e: self.hide_overlay())
        keyboard.add_hotkey("alt gr+=", self.toggle_overlay_threadsafe)

        self.refresh_tasks()

    def _set_app_icon(self):
        try:
            icon_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "focus_icon.ico")
            if not os.path.exists(icon_path):
                size = 128
                img = Image.new("RGBA", (size, size), (6, 27, 41, 255))
                draw = ImageDraw.Draw(img)
                draw.rectangle([2, 2, size - 3, size - 3], outline=(203, 185, 163, 255), width=4)
                bolt = [(72, 18), (34, 68), (62, 68), (52, 110), (94, 58), (66, 58)]
                draw.polygon(bolt, fill=(244, 231, 221, 255))
                img.save(icon_path, format="ICO", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128)])

            self.iconbitmap(icon_path)
            self.after(200, lambda: self.iconbitmap(icon_path))
        except Exception:
            pass

    def _style_windows_titlebar(self):
        try:
            hwnd = ctypes.windll.user32.GetParent(self.winfo_id())
            ctypes.windll.dwmapi.DwmSetWindowAttribute(
                hwnd, 20, ctypes.byref(ctypes.c_int(1)), ctypes.sizeof(ctypes.c_int)
            )
            ctypes.windll.dwmapi.DwmSetWindowAttribute(
                hwnd, 35, ctypes.byref(ctypes.c_int(0x00170E05)), ctypes.sizeof(ctypes.c_int)
            )
            ctypes.windll.dwmapi.DwmSetWindowAttribute(
                hwnd, 36, ctypes.byref(ctypes.c_int(0x00DDE7F4)), ctypes.sizeof(ctypes.c_int)
            )
        except Exception:
            pass

    def _build_ui(self):
        self.container = ctk.CTkFrame(
            self,
            fg_color=BG_NIGHT,
            border_width=1,
            border_color="#1f3545",
            corner_radius=0,
        )
        self.container.pack(fill="both", expand=True)

        # 1. Barre supérieure (Navigation Mois + Toggle Calendrier + Épingler)
        topbar = ctk.CTkFrame(self.container, fg_color=BG_DARK, corner_radius=0, height=42)
        topbar.pack(fill="x")
        topbar.pack_propagate(False)

        ctk.CTkButton(
            topbar,
            text="◀",
            width=38,
            height=42,
            corner_radius=0,
            font=("Outfit", 12, "bold"),
            fg_color="transparent",
            hover_color=BTN_CANARD,
            text_color=SAND,
            command=self.prev_month,
        ).pack(side="left")

        self.month_title_label = ctk.CTkLabel(
            topbar,
            text="",
            width=165,
            font=("Outfit", 13, "bold"),
            text_color=CREAM,
        )
        self.month_title_label.pack(side="left", padx=4)

        ctk.CTkButton(
            topbar,
            text="▶",
            width=38,
            height=42,
            corner_radius=0,
            font=("Outfit", 12, "bold"),
            fg_color="transparent",
            hover_color=BTN_CANARD,
            text_color=SAND,
            command=self.next_month,
        ).pack(side="left")

        ctk.CTkButton(
            topbar,
            text="AUJOURD'HUI",
            width=105,
            height=28,
            corner_radius=0,
            font=("Outfit", 10, "bold"),
            fg_color=BG_INPUT,
            hover_color=BTN_CANARD,
            text_color=SAND,
            command=self.go_today,
        ).pack(side="left", padx=8, pady=7)

        self.pin_var = ctk.BooleanVar(value=True)
        self.pin_btn = ctk.CTkButton(
            topbar,
            text="📌 ÉPINGLÉ",
            width=95,
            height=28,
            corner_radius=0,
            font=("Outfit", 10, "bold"),
            fg_color=BTN_CANARD,
            hover_color=BTN_HOVER,
            text_color=CREAM,
            command=self.toggle_pin,
        )
        self.pin_btn.pack(side="right", padx=(6, 12), pady=7)

        self.cal_toggle_btn = ctk.CTkButton(
            topbar,
            text="📅 MASQUER MOIS",
            width=125,
            height=28,
            corner_radius=0,
            font=("Outfit", 10, "bold"),
            fg_color=BG_INPUT,
            hover_color=BTN_CANARD,
            text_color=CREAM,
            command=self.toggle_calendar_grid,
        )
        self.cal_toggle_btn.pack(side="right", pady=7)

        # 2. Grille du Calendrier Mensuel complet
        self.calendar_wrapper = ctk.CTkFrame(
            self.container,
            fg_color=BG_INPUT,
            border_width=1,
            border_color="#162a38",
            corner_radius=0,
        )
        self.calendar_wrapper.pack(fill="x", padx=16, pady=(12, 6))

        for col in range(7):
            self.calendar_wrapper.grid_columnconfigure(col, weight=1, uniform="calcol")
            ctk.CTkLabel(
                self.calendar_wrapper,
                text=JOURS_COURTS[col],
                height=26,
                font=("Outfit", 10, "bold"),
                text_color=SAND,
                fg_color=BG_DARK,
            ).grid(row=0, column=col, sticky="nsew", padx=1, pady=(1, 2))

        self.cal_cells = []
        for r in range(1, 7):
            row_cells = []
            for c in range(7):
                btn = ctk.CTkButton(
                    self.calendar_wrapper,
                    text="",
                    height=34,
                    corner_radius=0,
                    font=("Outfit", 11, "bold"),
                    fg_color=BG_INPUT,
                    hover_color=BTN_HOVER,
                    text_color=CREAM,
                )
                btn.grid(row=r, column=c, sticky="nsew", padx=1, pady=1)
                row_cells.append(btn)
            self.cal_cells.append(row_cells)

        # 3. Ligne d'ajout rapide ciblée sur la date sélectionnée
        self.input_row = ctk.CTkFrame(self.container, fg_color="transparent", corner_radius=0)
        self.input_row.pack(fill="x", padx=16, pady=(6, 10))

        self.selected_day_label = ctk.CTkLabel(
            self.input_row,
            text="",
            width=120,
            height=42,
            font=("Outfit", 11, "bold"),
            fg_color=BTN_CANARD,
            text_color=CREAM,
        )
        self.selected_day_label.pack(side="left", padx=(0, 8))

        self.entry = ctk.CTkEntry(
            self.input_row,
            placeholder_text="AJOUTER UN ÉVÉNEMENT À CETTE DATE...",
            height=42,
            corner_radius=0,
            font=("Outfit", 13),
            fg_color=BG_INPUT,
            border_width=1,
            border_color="#1c3242",
            text_color=CREAM,
            placeholder_text_color="#6b6864",
        )
        self.entry.pack(side="left", fill="x", expand=True, padx=(0, 8))
        self.entry.bind("<Return>", lambda e: self.add_task())

        self.time_entry = ctk.CTkEntry(
            self.input_row,
            placeholder_text="14:00",
            width=70,
            height=42,
            corner_radius=0,
            font=("Outfit", 13),
            fg_color=BG_INPUT,
            border_width=1,
            border_color="#1c3242",
            text_color=CREAM,
            placeholder_text_color="#6b6864",
        )
        self.time_entry.pack(side="left", padx=(0, 8))
        self.time_entry.bind("<Return>", lambda e: self.add_task())

        self.priority_var = ctk.StringVar(value="NORMALE")
        self.priority_menu = ctk.CTkOptionMenu(
            self.input_row,
            values=["NORMALE", "HAUTE", "BASSE"],
            variable=self.priority_var,
            width=102,
            height=42,
            corner_radius=0,
            font=("Outfit", 11, "bold"),
            fg_color=BTN_CANARD,
            button_color=BTN_CANARD,
            button_hover_color=BTN_HOVER,
            dropdown_fg_color=BG_INPUT,
            dropdown_hover_color=BTN_CANARD,
            dropdown_text_color=CREAM,
            text_color=CREAM,
        )
        self.priority_menu.pack(side="right")

        # 4. Bandeau d'erreur
        self.status_label = ctk.CTkLabel(
            self.container,
            text="",
            font=("Outfit", 11, "bold"),
            text_color=DANGER,
            height=0,
        )
        self.status_label.pack(fill="x", padx=16)

        # 5. Liste des événements du jour sélectionné
        self.scroll_frame = ctk.CTkScrollableFrame(
            self.container,
            fg_color=BG_INPUT,
            corner_radius=0,
            scrollbar_button_color=BTN_CANARD,
            scrollbar_button_hover_color=BTN_HOVER,
        )
        self.scroll_frame.pack(fill="both", expand=True, padx=16, pady=(2, 16))

        self._render_calendar()

    # --- NAVIGATION CALENDRIER MENSUEL ---
    def toggle_calendar_grid(self):
        if self.calendar_open:
            self.calendar_wrapper.pack_forget()
            self.cal_toggle_btn.configure(text="📅 AFFICHER MOIS")
            self.calendar_open = False
        else:
            self.calendar_wrapper.pack(fill="x", padx=16, pady=(12, 6), before=self.input_row)
            self.cal_toggle_btn.configure(text="📅 MASQUER MOIS")
            self.calendar_open = True

    def prev_month(self):
        if self.view_month == 1:
            self.view_month = 12
            self.view_year -= 1
        else:
            self.view_month -= 1
        self._render_calendar()

    def next_month(self):
        if self.view_month == 12:
            self.view_month = 1
            self.view_year += 1
        else:
            self.view_month += 1
        self._render_calendar()

    def go_today(self):
        self.selected_date = date.today()
        self.view_year = self.selected_date.year
        self.view_month = self.selected_date.month
        self._render_calendar()
        self.render_tasks()

    def select_date(self, chosen: date):
        self.selected_date = chosen
        self.view_year = chosen.year
        self.view_month = chosen.month
        self._render_calendar()
        self.render_tasks()
        self.entry.focus_set()

    def _render_calendar(self):
        self.month_title_label.configure(text=f"{MOIS_LONGS[self.view_month - 1]} {self.view_year}")

        sel_text = f"📅 {JOURS_COURTS[self.selected_date.weekday()]} {self.selected_date.day:02d}/{self.selected_date.month:02d}/{str(self.selected_date.year)[2:]}"
        self.selected_day_label.configure(text=sel_text)

        counts = {}
        for t in self.tasks:
            d_str = t.get("due_date")
            if d_str:
                counts[d_str] = counts.get(d_str, 0) + 1

        cal = calendar.Calendar(firstweekday=0)
        month_days = cal.monthdatescalendar(self.view_year, self.view_month)
        while len(month_days) < 6:
            last_day = month_days[-1][-1]
            month_days.append([last_day + timedelta(days=i + 1) for i in range(7)])

        today_iso = date.today().isoformat()
        selected_iso = self.selected_date.isoformat()

        for r in range(6):
            for c in range(7):
                d = month_days[r][c]
                d_iso = d.isoformat()
                btn = self.cal_cells[r][c]
                nb = counts.get(d_iso, 0)
                in_month = (d.month == self.view_month)

                label = f"{d.day:02d} • {nb}" if nb > 0 else f"{d.day:02d}"

                if d_iso == selected_iso:
                    fg = BTN_CANARD
                    tc = CREAM
                elif d_iso == today_iso:
                    fg = "#122f42"
                    tc = CREAM
                elif not in_month:
                    fg = "#03090f"
                    tc = "#43494f"
                else:
                    fg = BG_INPUT
                    tc = SAND if nb > 0 else CREAM

                btn.configure(
                    text=label,
                    fg_color=fg,
                    text_color=tc,
                    command=lambda target_d=d: self.select_date(target_d),
                )

    # --- GESTION FENÊTRE WINDOWS ---
    def toggle_pin(self):
        new_state = not self.pin_var.get()
        self.pin_var.set(new_state)
        self.attributes("-topmost", new_state)
        if new_state:
            self.pin_btn.configure(text="📌 ÉPINGLÉ", fg_color=BTN_CANARD, text_color=CREAM)
        else:
            self.pin_btn.configure(text="📌 LIBRE", fg_color=BG_INPUT, text_color=SAND)

    def toggle_overlay_threadsafe(self):
        self.after(0, self.toggle_overlay)

    def toggle_overlay(self):
        if self.is_visible and self.state() != "iconic":
            self.hide_overlay()
        else:
            self.show_overlay()

    def show_overlay(self):
        self.deiconify()
        self.state("normal")
        self.lift()
        self.focus_force()
        self.entry.focus_set()
        self.is_visible = True
        self.refresh_tasks()

    def hide_overlay(self):
        self.withdraw()
        self.is_visible = False

    # --- SYNCHRONISATION API ---
    def _headers(self):
        return {
            "Authorization": f"Bearer {API_TOKEN}",
            "Content-Type": "application/json",
        }

    def refresh_tasks(self):
        def worker():
            try:
                r = requests.get(API_URL, headers=self._headers(), timeout=5)
                if r.status_code == 200:
                    self.tasks = r.json()
                    self.after(0, lambda: self.status_label.configure(text="", height=0))
                else:
                    self.after(0, lambda: self.status_label.configure(text=f"ERREUR API ({r.status_code})", height=22))
            except Exception:
                self.after(0, lambda: self.status_label.configure(text="API INJOIGNABLE (VÉRIFIE MAMP)", height=22))
            self.after(0, self._render_calendar)
            self.after(0, self.render_tasks)

        threading.Thread(target=worker, daemon=True).start()

    def add_task(self):
        title = self.entry.get().strip()
        if not title:
            return

        start_time = self.time_entry.get().strip() or None
        prio_map = {"NORMALE": "normal", "HAUTE": "high", "BASSE": "low"}
        priority = prio_map.get(self.priority_var.get(), "normal")
        due_date_iso = self.selected_date.isoformat()

        self.entry.delete(0, "end")
        self.time_entry.delete(0, "end")

        def worker():
            try:
                requests.post(
                    API_URL,
                    headers=self._headers(),
                    json={
                        "title": title,
                        "due_date": due_date_iso,
                        "start_time": start_time,
                        "priority": priority,
                    },
                    timeout=5,
                )
                self.refresh_tasks()
            except Exception:
                self.after(0, lambda: self.status_label.configure(text="ÉCHEC DE L'ENVOI VERS L'API", height=22))

        threading.Thread(target=worker, daemon=True).start()

    def toggle_done(self, task):
        next_state = 0 if int(task.get("is_done", 0)) else 1
        task["is_done"] = next_state
        self.render_tasks()

        def worker():
            try:
                requests.patch(
                    f"{API_URL}?id={task['id']}",
                    headers=self._headers(),
                    json={"is_done": next_state},
                    timeout=5,
                )
            except Exception:
                pass

        threading.Thread(target=worker, daemon=True).start()

    def delete_task(self, task_id):
        self.tasks = [t for t in self.tasks if t["id"] != task_id]
        self._render_calendar()
        self.render_tasks()

        def worker():
            try:
                requests.delete(
                    f"{API_URL}?id={task_id}",
                    headers=self._headers(),
                    timeout=5,
                )
            except Exception:
                pass

        threading.Thread(target=worker, daemon=True).start()

    def render_tasks(self):
        for widget in self.scroll_frame.winfo_children():
            widget.destroy()

        selected_iso = self.selected_date.isoformat()
        today_iso = date.today().isoformat()

        day_tasks = [
            t for t in self.tasks
            if (t.get("due_date") or today_iso) == selected_iso
        ]
        day_tasks.sort(key=lambda x: x.get("start_time") or "99:99:99")

        tag = "  •  AUJOURD'HUI" if selected_iso == today_iso else ""
        header_text = (
            f"  {JOURS_LONGS[self.selected_date.weekday()]} {self.selected_date.day:02d} "
            f"{MOIS_LONGS[self.selected_date.month - 1]} {self.selected_date.year}{tag}   ({len(day_tasks)})"
        )

        ctk.CTkLabel(
            self.scroll_frame,
            text=header_text,
            height=32,
            anchor="w",
            font=("Outfit", 11, "bold"),
            fg_color=BTN_CANARD,
            text_color=CREAM,
        ).pack(fill="x", pady=(4, 6), padx=2)

        if not day_tasks:
            ctk.CTkLabel(
                self.scroll_frame,
                text="AUCUN ÉVÉNEMENT PLANIFIÉ POUR CE JOUR",
                font=("Outfit", 12, "bold"),
                text_color=TEXT_MUTED,
            ).pack(pady=36)
            return

        for task in day_tasks:
            is_done = bool(int(task.get("is_done", 0)))
            prio = task.get("priority", "normal")
            accent_col = DANGER if prio == "high" else (SAND if prio == "normal" else BTN_CANARD)

            row = ctk.CTkFrame(
                self.scroll_frame,
                fg_color=BG_NIGHT,
                corner_radius=0,
            )
            row.pack(fill="x", pady=3, padx=2)

            bar = ctk.CTkFrame(row, width=4, fg_color=accent_col, corner_radius=0)
            bar.pack(side="left", fill="y")

            label_text = task["title"]
            if task.get("start_time"):
                label_text = f"[{task['start_time'][:5]}]   {label_text}"

            var = ctk.BooleanVar(value=is_done)
            cb = ctk.CTkCheckBox(
                row,
                text=label_text,
                variable=var,
                corner_radius=0,
                border_width=2,
                border_color=SAND,
                fg_color=BTN_CANARD,
                hover_color=BTN_HOVER,
                checkmark_color=CREAM,
                font=("Outfit", 13, "overstrike" if is_done else "normal"),
                text_color=TEXT_MUTED if is_done else CREAM,
                command=lambda t=task: self.toggle_done(t),
            )
            cb.pack(side="left", padx=12, pady=9, fill="x", expand=True)

            ctk.CTkButton(
                row,
                text="✕",
                width=28,
                height=26,
                corner_radius=0,
                fg_color="transparent",
                hover_color="#5c2323",
                text_color=SAND,
                font=("Outfit", 12, "bold"),
                command=lambda tid=task["id"]: self.delete_task(tid),
            ).pack(side="right", padx=8)


if __name__ == "__main__":
    mutex = ctypes.windll.kernel32.CreateMutexW(None, False, "BlueRisingFocusOverlayMutex")
    if ctypes.windll.kernel32.GetLastError() == 183:
        raise SystemExit(0)

    try:
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("bluerising.focus.overlay.1")
    except Exception:
        pass

    app = AgendaOverlay()
    app.mainloop()