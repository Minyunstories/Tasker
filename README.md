# Aufgaben

Eine Aufgaben-App für den Browser, angelehnt an Todoist.

- **Schnell eintragen** in einer Zeile mit deutschen Wörtern: „Zahnarzt anrufen morgen um 15 Uhr“, „Müll raus jeden Montag“, „Gießen alle zwei Wochen“, „Bericht am 24.12. p1 #arbeit“. Dazu Datum, Uhrzeit, Liste und Priorität per Auswahl.
- **Heute** und **Diese Woche**, **Listen** (z. B. Privat, Gamedev, Arbeit) und ein **Eingang**.
- **Abhaken**: erledigte Aufgaben werden durchgestrichen und grau, bis du auf **Aufräumen** tippst.
- **Wiederkehrende Aufgaben**: beim Abhaken entsteht die nächste.
- **Unteraufgaben**, für größere Vorhaben als **Kanban-Board** (Offen, In Arbeit, Erledigt) mit Ziehen, auch auf dem Handy.
- **Kalender**: pro Aufgabe in Google Kalender oder als .ics eintragen, oder alle Aufgaben mit Datum automatisch in einen eigenen Google-Kalender „Aufgaben“ spiegeln. Der Kalender auf dem Handy erinnert dann per Push.
- **Offline** nutzbar und als App installierbar.
- **Synchronisation** zwischen Geräten über ein eigenes privates GitHub-Repository. Der Zugangsschlüssel bleibt im Browser des jeweiligen Geräts.

Alle Aufgaben liegen lokal im Browser und im eigenen privaten Repository. Diese Seite speichert und sieht nichts davon.

## Entwicklung

```
npm install
npm run dev      # lokal starten
npm test         # Tests
npm run build    # Produktionsstand in dist/
```

Gebaut mit React, TypeScript und Vite.
