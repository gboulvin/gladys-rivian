# Rivian

Rivian-Fahrzeuge: Akku, Reichweite, Verriegelung, Klimatisierung, Standort.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **Rivian** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container startet: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Tab **Konfiguration** und melden Sie sich mit Ihrem Rivian-Konto an (das der mobilen App):

- **Rivian-E-Mail** und **Rivian-Passwort**;
- **Einmalcode**: Rivian kann bei der ersten Anmeldung einen Code per SMS oder E-Mail senden. Geben Sie ihn ein, speichern Sie erneut und leeren Sie das Feld danach;
- **Entfernungseinheit**: Kilometer oder Meilen;
- **Aktualisierungsintervall**: wie oft die Fahrzeuge gelesen werden (standardmäßig 5 Minuten). Zu häufiges Lesen kann das Fahrzeug wachhalten und den Akku entladen.

Die Schaltfläche **Rivian-Verbindung testen** prüft die Anmeldung und zählt Ihre Fahrzeuge. Das Passwort wird nie protokolliert; nur die Sitzungstoken werden im privaten Speicher der Integration aufbewahrt.

## Nutzung

Ihre Fahrzeuge erscheinen im Entdeckungs-Tab: Fügen Sie sie hinzu. Jedes Fahrzeug bietet:

- Akkustand, Reichweite, Ladelimit;
- Lade- und Steckerstatus;
- Türen und Klappen verriegelt (nur verriegelt, wenn alles verriegelt ist);
- Klimastatus und Innenraumtemperatur;
- Kilometerstand und Standort (`Breite,Länge`).

## Szenen und Dashboards

**Auslöser**: _Ladezustand geändert_ (Laden gestartet oder beendet) und _Verriegelung geändert_ (ver- oder entriegelt), mit Fahrzeug und Zustand als Filter und dem Akkustand als Variable. Pro Änderung wird ein Ereignis gesendet.

**Aktion**: _Fahrzeug aktualisieren_ liest das Fahrzeug sofort und gibt Akkustand, Reichweite, Laden und Verriegelung an die folgenden Aktionen der Szene weiter.

**Widget**: _Rivian-Fahrzeug_ zeigt Akku und Reichweite live, den Lade-, Verriegelungs- und Klimastatus sowie eine Aktualisieren-Schaltfläche.

## Einschränkungen

- Alles läuft über die Rivian-Cloud (kein lokaler Zugriff); die Integration funktioniert nur für Konten der Länder, in denen Rivian aktiv ist (USA und Kanada).
- Die Funktionen sind **schreibgeschützt**: Verriegelung und Klimatisierung lassen sich noch nicht über Gladys steuern, da Rivian diese Befehle nur von einem registrierten Telefonschlüssel akzeptiert.
- Die Rivian-API ist nicht offiziell dokumentiert und kann sich ohne Vorankündigung ändern.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-rivian/issues).
